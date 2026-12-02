using backend.Domain.Entities;

namespace backend.Application.Interfaces;

public interface ISkateRepository
{
    // Alle Bestände inklusive Regalfach laden
    Task<List<Skate>> GetAllAsync();

    // Bestand zur Änderung laden
    Task<Skate?> GetByIdForUpdateAsync(int id);

    // Gesamtbelegung eines Regalfachs ermitteln
    Task<int> GetOccupiedPairsAsync(int storageLocationId);

    // Prüfen, ob dieselbe Kombination im Regalfach existiert
    Task<bool> ExistsDuplicateAsync(
        string type,
        string category,
        string color,
        int size,
        int storageLocationId);

    // Neuen Bestand zur Speicherung vormerken
    Task AddAsync(Skate skate);
}