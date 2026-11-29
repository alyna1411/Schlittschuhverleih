using backend.Application.DTOs.Skates;
using backend.Application.Interfaces;
using backend.Domain.Entities;
using backend.Domain.Rules;

namespace backend.Application.Services;

public class SkateService
{
    private readonly ISkateRepository _skateRepository;
    private readonly IStorageRepository _storageRepository;
    private readonly IUnitOfWork _unitOfWork;

    public SkateService(
        ISkateRepository skateRepository,
        IStorageRepository storageRepository,
        IUnitOfWork unitOfWork)
    {
        _skateRepository = skateRepository;
        _storageRepository = storageRepository;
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
            throw new ArgumentException(
                "Ungültige Kombination aus Typ, Kategorie und Farbe.");
        }

        if (!SkateRules.IsValidSize(dto.Size) ||
            !SkateRules.IsValidInitialQuantity(dto.Quantity))
        {
            throw new ArgumentException(
                "Ungültige Größe oder Menge.");
        }

        // Regalfachcode vereinheitlichen und prüfen
        string code = dto.StorageLocation?.Trim().ToUpperInvariant()
            ?? string.Empty;

        if (!StorageRules.IsValidCode(code))
            throw new ArgumentException("Ungültiger Regalfachcode.");

        var location = await _storageRepository.GetByCodeAsync(code);

        if (location is null)
            throw new ArgumentException("Regalfach existiert nicht.");

        await EnsureStorageCapacityAsync(
            location.Id,
            dto.Quantity,
            location.MaxCapacity);

        // Schlittschuheigenschaften für eine eindeutige Speicherung vereinheitlichen
        string type = NormalizeValue(dto.Type);
        string category = NormalizeValue(dto.Category);
        string color = NormalizeValue(dto.Color);

        // Alternative Schreibweise der Farbe Weiß vereinheitlichen
        if (color == "Weiss")
            color = "Weiß";

        // Doppelte Schlittschuhkombination verhindern
        bool duplicate = await _skateRepository.ExistsDuplicateAsync(
            type,
            category,
            color,
            dto.Size,
            location.Id);

        if (duplicate)
        {
            throw new InvalidOperationException(
                "Schlittschuhe existieren bereits im Regalfach.");
        }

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

        return ToResponseDto(skate, location.Code);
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
            throw new InvalidOperationException(
                "Das Regalfach hat nicht genügend freie Slots.");
        }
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