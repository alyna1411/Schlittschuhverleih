using backend.Application.Interfaces;
using backend.Domain.Entities;
using backend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace backend.Infrastructure.Repositories;

public class RentalRepository : IRentalRepository
{
    private readonly SkateDbContext _db;

    public RentalRepository(SkateDbContext db)
    {
        _db = db;
    }

    // Alle aktiven Ausleihen mit Schlittschuhdaten laden
    public async Task<List<Rental>> GetAllAsync()
    {
        return await _db.Rentals
            .AsNoTracking()
            .Include(r => r.Skate)
            .OrderByDescending(r => r.RentedAt)
            .ThenByDescending(r => r.Id)
            .ToListAsync();
    }

    // Prüfen, ob ein Rückgabecode bereits verwendet wird
    public async Task<bool> ReturnCodeExistsAsync(
        string returnCode)
    {
        return await _db.Rentals
            .AnyAsync(r => r.ReturnCode == returnCode);
    }

    // Neue Ausleihe zur Speicherung vormerken
    public async Task AddAsync(Rental rental)
    {
        await _db.Rentals.AddAsync(rental);
    }
}