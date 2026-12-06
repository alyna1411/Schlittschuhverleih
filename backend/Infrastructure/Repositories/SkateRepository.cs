using backend.Application.Interfaces;
using backend.Domain.Entities;
using backend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace backend.Infrastructure.Repositories;

public class SkateRepository : ISkateRepository
{
    private readonly SkateDbContext _db;

    public SkateRepository(SkateDbContext db)
    {
        _db = db;
    }

    // Alle Bestände inklusive Regalfach laden
    public async Task<List<Skate>> GetAllAsync()
    {
        return await _db.Skates
            .AsNoTracking()
            .Include(s => s.StorageLocationEntity)
            .OrderBy(s => s.Type)
            .ThenBy(s => s.Category)
            .ThenBy(s => s.Size)
            .ToListAsync();
    }

    // Bestand für Änderungen inklusive Regalfach laden
    public async Task<Skate?> GetByIdForUpdateAsync(int id)
    {
        return await _db.Skates
            .Include(s => s.StorageLocationEntity)
            .FirstOrDefaultAsync(s => s.Id == id);
    }

    // Gesamtbelegung eines Regalfachs ermitteln
    public async Task<int> GetOccupiedPairsAsync(
        int storageLocationId)
    {
        return await _db.Skates
            .Where(s => s.StorageLocationId == storageLocationId)
            .SumAsync(s => s.TotalQuantity);
    }

    // Prüfen, ob dieselbe Kombination im Regalfach existiert,
    // optional unter Ausschluss eines bestimmten Bestands
    public async Task<bool> ExistsDuplicateAsync(
        string type,
        string category,
        string color,
        int size,
        int storageLocationId,
        int? excludeSkateId = null)
    {
        return await _db.Skates.AnyAsync(s =>
            s.Type == type &&
            s.Category == category &&
            s.Color == color &&
            s.Size == size &&
            s.StorageLocationId == storageLocationId &&
            (!excludeSkateId.HasValue ||
             s.Id != excludeSkateId.Value));
    }

    // Neuen Bestand zur Speicherung vormerken
    public async Task AddAsync(Skate skate)
    {
        await _db.Skates.AddAsync(skate);
    }

    // Bestand zum Löschen vormerken
    public void Remove(Skate skate)
    {
        _db.Skates.Remove(skate);
    }
}