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

    // Gesamtbelegung eines Regalfachs ermitteln
    public async Task<int> GetOccupiedPairsAsync(
        int storageLocationId)
    {
        return await _db.Skates
            .Where(s => s.StorageLocationId == storageLocationId)
            .SumAsync(s => s.TotalQuantity);
    }

    // Prüfen, ob eine Schlittschuhkombination im Regalfach existiert
    public async Task<bool> ExistsDuplicateAsync(
        string type,
        string category,
        string color,
        int size,
        int storageLocationId)
    {
        return await _db.Skates.AnyAsync(s =>
            s.Type == type &&
            s.Category == category &&
            s.Color == color &&
            s.Size == size &&
            s.StorageLocationId == storageLocationId);
    }

    // Neuen Bestand zur Speicherung vormerken
    public async Task AddAsync(Skate skate)
    {
        await _db.Skates.AddAsync(skate);
    }
}