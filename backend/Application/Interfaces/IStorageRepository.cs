using backend.Domain.Entities;

namespace backend.Application.Interfaces;

// Regalfachdaten mit zusammengefasster Bestandsbelegung
public record StorageOccupancy(
    int Id,
    string Code,
    int MaxCapacity,
    int OccupiedPairs);

public interface IStorageRepository
{
    // Regalfach anhand seines Codes suchen
    Task<StorageLocation?> GetByCodeAsync(string code);

    // Alle Regalfächer mit ihrer aktuellen Belegung laden
    Task<List<StorageOccupancy>> GetAllWithOccupancyAsync();
}