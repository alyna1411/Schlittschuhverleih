using backend.Domain.Entities;

namespace backend.Application.Interfaces;

public interface IRentalRepository
{
    // Alle aktiven Ausleihen mit Schlittschuhdaten laden
    Task<List<Rental>> GetAllAsync();

    // Prüfen, ob ein Rückgabecode bereits existiert
    Task<bool> ReturnCodeExistsAsync(string returnCode);

    // Neue Ausleihe zur Speicherung vormerken
    Task AddAsync(Rental rental);
}