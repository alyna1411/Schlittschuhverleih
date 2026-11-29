using backend.Application.Interfaces;
using backend.Domain.Entities;
using backend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace backend.Infrastructure.Repositories;

public class StorageRepository : IStorageRepository
{
    private readonly SkateDbContext _db;

    public StorageRepository(SkateDbContext db)
    {
        _db = db;
    }

    // Regalfach anhand des Codes suchen
    public async Task<StorageLocation?> GetByCodeAsync(
        string code)
    {
        return await _db.StorageLocations
            .FirstOrDefaultAsync(r => r.Code == code);
    }

    // Alle Regalfächer inklusive aktueller Belegung laden
    public async Task<List<StorageOccupancy>>
        GetAllWithOccupancyAsync()
    {
        return await _db.StorageLocations
            .AsNoTracking()
            .OrderBy(r => r.Code)
            .Select(r => new StorageOccupancy(
                r.Id,
                r.Code,
                r.MaxCapacity,
                r.Skates.Sum(s => s.TotalQuantity)))
            .ToListAsync();
    }
}