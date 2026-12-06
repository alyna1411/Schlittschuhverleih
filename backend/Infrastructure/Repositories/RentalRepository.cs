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

    // Aktive Ausleihe mit Schlittschuhbestand und Lagerort zur Änderung laden
    public async Task<Rental?> GetByReturnCodeAsync(
        string returnCode)
    {
        return await _db.Rentals
            .Include(r => r.Skate)
            .ThenInclude(s => s.StorageLocationEntity)
            .FirstOrDefaultAsync(r =>
                r.ReturnCode == returnCode);
    }

    // Prüfen, ob ein Rückgabecode bereits verwendet wird
    public async Task<bool> ReturnCodeExistsAsync(
        string returnCode)
    {
        return await _db.Rentals
            .AnyAsync(r => r.ReturnCode == returnCode);
    }

    // Prüfen, ob aktive Ausleihen für einen Bestand existieren
    public async Task<bool> HasActiveRentalsForSkateAsync(
        int skateId)
    {
        return await _db.Rentals
            .AnyAsync(r => r.SkateId == skateId);
    }

    // Neue Ausleihe zur Speicherung vormerken
    public async Task AddAsync(Rental rental)
    {
        await _db.Rentals.AddAsync(rental);
    }

    // Abgeschlossene Ausleihe zum Löschen vormerken
    public void Remove(Rental rental)
    {
        _db.Rentals.Remove(rental);
    }
}