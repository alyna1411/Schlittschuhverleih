using System.Security.Cryptography;
using System.Text.RegularExpressions;
using backend.Application.DTOs.Rentals;
using backend.Application.Exceptions;
using backend.Application.Interfaces;
using backend.Domain.Entities;

namespace backend.Application.Services;

public class RentalService
{
    private readonly ISkateRepository _skateRepository;
    private readonly IRentalRepository _rentalRepository;
    private readonly IUnitOfWork _unitOfWork;

    // Maximale Anzahl an Versuchen zur Rückgabecode-Generierung
    private const int MaxReturnCodeAttempts = 10;

    public RentalService(
        ISkateRepository skateRepository,
        IRentalRepository rentalRepository,
        IUnitOfWork unitOfWork)
    {
        _skateRepository = skateRepository;
        _rentalRepository = rentalRepository;
        _unitOfWork = unitOfWork;
    }

    // Alle aktiven Ausleihen abrufen
    public async Task<List<RentalResponseDto>> GetAllAsync()
    {
        var rentals = await _rentalRepository.GetAllAsync();

        return rentals
            .Select(ToResponseDto)
            .ToList();
    }

    // Schlittschuhe ausleihen und eindeutigen Rückgabecode erstellen
    public async Task<RentalResponseDto> CreateAsync(CreateRentalDto dto)
    {
        // Prüfen, ob eine gültige Bestands-ID angegeben wurde
        if (dto.SkateId < 1)
        {
            throw new ApplicationValidationException(
                "Ungültige Bestands-ID.");
        }

        // Transaktion für Ausleihe und Bestandsänderung starten
        await using var transaction =
            await _unitOfWork.BeginTransactionAsync();

        // Gewünschten Schlittschuhbestand zur Änderung laden
        var skate =
            await _skateRepository.GetByIdForUpdateAsync(dto.SkateId);

        if (skate is null)
        {
            throw new ApplicationValidationException(
                "Schlittschuhe existieren nicht.");
        }

        // Ausleihe verhindern, wenn kein Paar mehr verfügbar ist
        if (skate.AvailableQuantity < 1)
        {
            throw new ConflictException(
                "Schlittschuhe aktuell nicht verfügbar.");
        }

        // Eindeutigen Rückgabecode vor der Bestandsänderung erzeugen
        string returnCode = await GenerateUniqueReturnCodeAsync();

        // Verfügbaren Bestand um ein Paar reduzieren
        skate.AvailableQuantity--;

        // Neue aktive Ausleihe erstellen
        var rental = new Rental
        {
            SkateId = skate.Id,
            Skate = skate,
            RentedAt = DateTime.UtcNow,
            ReturnCode = returnCode
        };

        // Ausleihe und Bestandsänderung gemeinsam speichern
        await _rentalRepository.AddAsync(rental);
        await _unitOfWork.SaveChangesAsync();

        // Transaktion nach erfolgreicher Speicherung abschließen
        await transaction.CommitAsync();

        // Ausleihdaten einschließlich Rückgabecode zurückgeben
        return ToResponseDto(rental);
    }

    // Ausgeliehene Schlittschuhe anhand des Rückgabecodes zurückgeben
    public async Task<ReturnResponseDto?> ReturnAsync(ReturnSkateDto dto)
    {
        // Rückgabecode vereinheitlichen
        string returnCode = dto.ReturnCode?.Trim().ToUpperInvariant()
            ?? string.Empty;

        // Vollständigkeit und Format des Rückgabecodes überprüfen
        if (string.IsNullOrEmpty(returnCode))
        {
            throw new ApplicationValidationException(
                "Der Rückgabecode ist erforderlich.");
        }

        if (!Regex.IsMatch(returnCode, @"\A[A-Z0-9]{4}-[A-Z0-9]{4}\z"))
        {
            throw new ApplicationValidationException(
                "Der Rückgabecode muss dem Format XXXX-XXXX entsprechen.");
        }

        // Transaktion für Rückgabe und Bestandsänderung starten
        await using var transaction =
            await _unitOfWork.BeginTransactionAsync();

        // Aktive Ausleihe inklusive Schlittschuhbestand und Lagerort laden
        var rental =
            await _rentalRepository.GetByReturnCodeAsync(returnCode);

        // Nicht vorhandenen oder bereits verwendeten Rückgabecode melden
        if (rental is null)
        {
            return null;
        }
        var skate = rental.Skate;

        // Rückgabe bei ungültigem verfügbarem Bestand verhindern
        if (skate.AvailableQuantity < 0)
        {
            throw new ConflictException(
                "Die Rückgabe ist aufgrund eines ungültigen Bestandszustands nicht möglich.");
        }

        // Überschreitung des Gesamtbestands durch die Rückgabe verhindern
        if (skate.AvailableQuantity >= skate.TotalQuantity)
        {
            throw new ConflictException(
                "Die Rückgabe ist nicht möglich, da der Bestand bereits vollständig verfügbar ist.");
        }

        // Rückgabeinformationen mit aktuellem Lagerort zusammenstellen
        var response = new ReturnResponseDto
        {
            SkateId = skate.Id,
            Type = skate.Type,
            Category = skate.Category,
            Color = skate.Color,
            Size = skate.Size,
            StorageLocation = skate.StorageLocationEntity.Code
        };

        // Verfügbaren Bestand um ein zurückgegebenes Paar erhöhen
        skate.AvailableQuantity++;

        // Abgeschlossene Ausleihe entfernen
        _rentalRepository.Remove(rental);

        // Rückgabe und Bestandsänderung gemeinsam speichern
        await _unitOfWork.SaveChangesAsync();

        // Transaktion nach erfolgreicher Rückgabe abschließen
        await transaction.CommitAsync();

        // Rückgabeinformationen für die Benutzeroberfläche zurückgeben
        return response;
    }

    // Rückgabecode erzeugen und auf Eindeutigkeit prüfen
    private async Task<string> GenerateUniqueReturnCodeAsync()
    {
        for (int attempt = 0; attempt < MaxReturnCodeAttempts; attempt++)
        {
            string returnCode = GenerateReturnCode();

            if (!await _rentalRepository.ReturnCodeExistsAsync(returnCode))
            {
                return returnCode;
            }
        }

        // Fehlgeschlagene Codegenerierung als internen technischen Fehler melden
        throw new InvalidOperationException(
            "Es konnte kein eindeutiger Rückgabecode erzeugt werden.");
    }

    // Zufälligen Rückgabecode im Format XXXX-XXXX erzeugen
    private static string GenerateReturnCode()
    {
        const string characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

        Span<char> code = stackalloc char[9];

        for (int i = 0; i < code.Length; i++)
        {
            if (i == 4)
            {
                code[i] = '-';
                continue;
            }

            int index = RandomNumberGenerator.GetInt32(characters.Length);
            code[i] = characters[index];
        }

        return new string(code);
    }

    // Gemeinsame Zuordnung vom Entity zum Response-DTO
    private static RentalResponseDto ToResponseDto(Rental rental)
    {
        return new RentalResponseDto
        {
            Id = rental.Id,
            SkateId = rental.SkateId,
            Type = rental.Skate.Type,
            Category = rental.Skate.Category,
            Color = rental.Skate.Color,
            Size = rental.Skate.Size,
            RentedAt = DateTime.SpecifyKind(
                rental.RentedAt, DateTimeKind.Utc),
            ReturnCode = rental.ReturnCode
        };
    }
}