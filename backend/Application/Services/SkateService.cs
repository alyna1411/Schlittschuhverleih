using backend.Application.DTOs.Skates;
using backend.Application.Exceptions;
using backend.Application.Interfaces;
using backend.Domain.Entities;
using backend.Domain.Rules;

namespace backend.Application.Services;

public class SkateService
{
    private readonly ISkateRepository _skateRepository;
    private readonly IStorageRepository _storageRepository;
    private readonly IRentalRepository _rentalRepository;
    private readonly IUnitOfWork _unitOfWork;

    public SkateService(
        ISkateRepository skateRepository,
        IStorageRepository storageRepository,
        IRentalRepository rentalRepository,
        IUnitOfWork unitOfWork)
    {
        _skateRepository = skateRepository;
        _storageRepository = storageRepository;
        _rentalRepository = rentalRepository;
        _unitOfWork = unitOfWork;
    }

    // Gesamten Schlittschuhbestand abrufen
    public async Task<List<SkateResponseDto>> GetAllAsync()
    {
        var skates = await _skateRepository.GetAllAsync();

        return skates
            .Select(s => ToResponseDto(
                s, s.StorageLocationEntity.Code))
            .ToList();
    }

    // Neue Schlittschuhe hinzufügen
    public async Task<SkateResponseDto> CreateAsync(CreateSkateDto dto)
    {
        // Schlittschuhdaten validieren
        if (!SkateRules.IsValidCombination(
                dto.Type, dto.Category, dto.Color))
        {
            throw new ApplicationValidationException(
                "Ungültige Kombination aus Typ, Kategorie und Farbe.");
        }

        if (!SkateRules.IsValidSize(dto.Size) ||
            !SkateRules.IsValidInitialQuantity(dto.Quantity))
        {
            throw new ApplicationValidationException(
                "Ungültige Größe oder Menge.");
        }

        // Regalfachcode vereinheitlichen und prüfen
        string code = NormalizeStorageCode(dto.StorageLocation);

        if (!StorageRules.IsValidCode(code))
        {
            throw new ApplicationValidationException(
                "Ungültiger Regalfachcode.");
        }

        // Schlittschuheigenschaften für eine eindeutige Speicherung vereinheitlichen
        string type = NormalizeValue(dto.Type);
        string category = NormalizeValue(dto.Category);
        string color = NormalizeValue(dto.Color);

        // Alternative Schreibweise der Farbe Weiß vereinheitlichen
        if (color == "Weiss")
        {
            color = "Weiß";
        }

        // Transaktion für Bestandsprüfung und Neuanlage starten
        await using var transaction =
            await _unitOfWork.BeginTransactionAsync();

        // Regalfach laden und dessen Existenz prüfen
        var location = await _storageRepository.GetByCodeAsync(code);

        if (location is null)
        {
            throw new ApplicationValidationException(
                "Regalfach existiert nicht.");
        }

        // Verfügbare Regalfachkapazität prüfen
        await EnsureStorageCapacityAsync(
            location.Id,
            dto.Quantity,
            location.MaxCapacity);

        // Doppelte Schlittschuhkombination verhindern
        bool duplicate = await _skateRepository.ExistsDuplicateAsync(
            type,
            category,
            color,
            dto.Size,
            location.Id);

        if (duplicate)
        {
            throw new ConflictException(
                "Schlittschuhe existieren bereits im Regalfach.");
        }

        // Neuen Schlittschuhbestand mit vollständig verfügbaren Paaren erstellen
        var skate = new Skate
        {
            Type = type,
            Category = category,
            Color = color,
            Size = dto.Size,
            TotalQuantity = dto.Quantity,
            AvailableQuantity = dto.Quantity,
            StorageLocationId = location.Id
        };

        // Neuen Bestand vormerken und speichern
        await _skateRepository.AddAsync(skate);
        await _unitOfWork.SaveChangesAsync();

        // Transaktion nach erfolgreicher Neuanlage abschließen
        await transaction.CommitAsync();

        return ToResponseDto(skate, location.Code);
    }

    // Bestand eines vorhandenen Schlittschuhs erhöhen oder reduzieren
    public async Task<SkateResponseDto?> UpdateQuantityAsync(
        int id,
        UpdateSkateQuantityDto dto)
    {
        // Änderungsmenge und Änderungsart validieren
        if (dto.Amount < 1 ||
            (dto.Action != "increase" && dto.Action != "decrease"))
        {
            throw new ApplicationValidationException(
                "Ungültige Bestandsänderung.");
        }

        // Transaktion für Bestandsprüfung und Mengenänderung starten
        await using var transaction =
            await _unitOfWork.BeginTransactionAsync();

        // Vorhandenen Bestand zur Änderung laden
        var skate = await _skateRepository.GetByIdForUpdateAsync(id);

        if (skate is null)
        {
            return null;
        }

        if (dto.Action == "increase")
        {
            // Regalfachkapazität vor der Bestandserhöhung prüfen
            await EnsureStorageCapacityAsync(
                skate.StorageLocationId,
                dto.Amount,
                skate.StorageLocationEntity.MaxCapacity);

            // Integerüberlauf bei der Bestandserhöhung verhindern
            if ((long)skate.TotalQuantity + dto.Amount > int.MaxValue ||
                (long)skate.AvailableQuantity + dto.Amount > int.MaxValue)
            {
                throw new ConflictException(
                    "Die Bestandsmenge ist zu groß.");
            }

            // Gesamtbestand und verfügbaren Bestand erhöhen
            skate.TotalQuantity += dto.Amount;
            skate.AvailableQuantity += dto.Amount;
        }
        else
        {
            // Mindestbestand und verfügbare Menge prüfen
            if (!StorageRules.CanReduceQuantity(
                    skate.TotalQuantity,
                    skate.AvailableQuantity,
                    dto.Amount))
            {
                throw new ConflictException(
                    "Die Menge kann nicht reduziert werden. " +
                    "Mindestens ein Paar muss im Gesamtbestand bleiben " +
                    "und die Reduktionsmenge darf den verfügbaren " +
                    "Bestand nicht überschreiten.");
            }

            // Gesamtbestand und verfügbaren Bestand reduzieren
            skate.TotalQuantity -= dto.Amount;
            skate.AvailableQuantity -= dto.Amount;
        }

        // Bestandsänderung speichern
        await _unitOfWork.SaveChangesAsync();

        // Transaktion nach erfolgreicher Mengenänderung abschließen
        await transaction.CommitAsync();

        // Aktualisierte Bestandsdaten zurückgeben
        return ToResponseDto(
            skate, skate.StorageLocationEntity.Code);
    }

    // Vorhandene Schlittschuhe in ein anderes Regalfach verschieben
    public async Task<SkateResponseDto?> UpdateStorageAsync(
        int id,
        UpdateSkateStorageDto dto)
    {
        // Zielregalfachcode vereinheitlichen und validieren
        string code = NormalizeStorageCode(dto.StorageLocation);

        if (!StorageRules.IsValidCode(code))
        {
            throw new ApplicationValidationException(
                "Ungültiger Regalfachcode.");
        }

        // Transaktion für Bestandsprüfung und Lagerortwechsel starten
        await using var transaction =
            await _unitOfWork.BeginTransactionAsync();

        // Vorhandenen Bestand zur Änderung laden
        var skate = await _skateRepository.GetByIdForUpdateAsync(id);

        if (skate is null)
        {
            return null;
        }

        // Zielregalfach laden und dessen Existenz prüfen
        var targetLocation =
            await _storageRepository.GetByCodeAsync(code);

        if (targetLocation is null)
        {
            throw new ApplicationValidationException(
                "Zielregalfach existiert nicht.");
        }

        // Keine Änderung, wenn das Regalfach bereits stimmt
        if (skate.StorageLocationId == targetLocation.Id)
        {
            return ToResponseDto(skate, targetLocation.Code);
        }

        // Kapazität für den gesamten Bestand im Zielregalfach prüfen
        await EnsureStorageCapacityAsync(
            targetLocation.Id,
            skate.TotalQuantity,
            targetLocation.MaxCapacity);

        // Doppelte Schlittschuhkombination im Zielregalfach verhindern
        bool duplicate = await _skateRepository.ExistsDuplicateAsync(
            skate.Type,
            skate.Category,
            skate.Color,
            skate.Size,
            targetLocation.Id,
            skate.Id);

        if (duplicate)
        {
            throw new ConflictException(
                "Schlittschuhe existieren bereits im Regalfach.");
        }

        // Lagerort ändern, ohne die Bestandsmengen zu verändern
        skate.StorageLocationId = targetLocation.Id;

        // Lagerortwechsel speichern
        await _unitOfWork.SaveChangesAsync();

        // Transaktion nach erfolgreichem Lagerortwechsel abschließen
        await transaction.CommitAsync();

        // Aktualisierte Bestandsdaten zurückgeben
        return ToResponseDto(skate, targetLocation.Code);
    }

    // Schlittschuhe aus dem Bestand löschen
    public async Task<bool> DeleteAsync(int id)
    {
        // Transaktion für Löschprüfung und Bestandslöschung starten
        await using var transaction =
            await _unitOfWork.BeginTransactionAsync();

        // Vorhandenen Bestand zur Löschung laden
        var skate = await _skateRepository.GetByIdForUpdateAsync(id);

        if (skate is null)
        {
            return false;
        }

        // Löschung verhindern, wenn der Bestand nicht vollständig verfügbar ist
        if (skate.AvailableQuantity != skate.TotalQuantity)
        {
            throw new ConflictException(
                "Schlittschuhe können nur gelöscht werden, " +
                "wenn alle Paare verfügbar sind.");
        }

        // Löschung bei bestehenden aktiven Ausleihen verhindern
        bool hasActiveRentals =
            await _rentalRepository.HasActiveRentalsForSkateAsync(id);

        if (hasActiveRentals)
        {
            throw new ConflictException(
                "Schlittschuhe können nicht gelöscht werden, " +
                "solange noch aktive Ausleihen vorhanden sind.");
        }

        // Bestand zum Löschen vormerken und Änderung speichern
        _skateRepository.Remove(skate);
        await _unitOfWork.SaveChangesAsync();

        // Transaktion nach erfolgreicher Löschung abschließen
        await transaction.CommitAsync();

        return true;
    }

    // Prüfen, ob ein Regalfach genügend zusätzliche Paare aufnehmen kann
    private async Task EnsureStorageCapacityAsync(
        int storageLocationId,
        int additionalQuantity,
        int maxCapacity)
    {
        int occupiedPairs =
            await _skateRepository.GetOccupiedPairsAsync(storageLocationId);

        if (!StorageRules.HasEnoughCapacity(
                occupiedPairs,
                additionalQuantity,
                maxCapacity))
        {
            throw new ConflictException(
                "Das Regalfach hat nicht genügend freie Slots.");
        }
    }

    // Regalfachcode vereinheitlichen und auf gültiges Format prüfen
    private static string NormalizeStorageCode(string? value)
    {
        string code = value?.Trim().ToUpperInvariant()
            ?? string.Empty;

        if (!StorageRules.IsValidCode(code))
        {
            throw new ApplicationValidationException(
                "Ungültiger Regalfachcode.");
        }

        return code;
    }

    // Schreibweise vereinheitlichen
    private static string NormalizeValue(string value)
    {
        string normalized = value.Trim().ToLowerInvariant();

        return char.ToUpperInvariant(normalized[0]) +
               normalized[1..];
    }

    // Gemeinsame Zuordnung vom Entity zum Response-DTO
    private static SkateResponseDto ToResponseDto(
        Skate skate,
        string storageLocation)
    {
        return new SkateResponseDto
        {
            Id = skate.Id,
            Type = skate.Type,
            Category = skate.Category,
            Color = skate.Color,
            Size = skate.Size,
            TotalQuantity = skate.TotalQuantity,
            AvailableQuantity = skate.AvailableQuantity,
            StorageLocation = storageLocation
        };
    }
}