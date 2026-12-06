using backend.Domain.Entities;

namespace backend.Application.Interfaces;

public interface IRentalRepository
{
    // Alle aktiven Ausleihen mit Schlittschuhdaten laden
    Task<List<Rental>> GetAllAsync();

    // Aktive Ausleihe mit Schlittschuhbestand und Lagerort zur Änderung laden
    Task<Rental?> GetByReturnCodeAsync(string returnCode);

    // Prüfen, ob ein Rückgabecode bereits existiert
    Task<bool> ReturnCodeExistsAsync(string returnCode);

    // Prüfen, ob aktive Ausleihen für einen Bestand existieren
    Task<bool> HasActiveRentalsForSkateAsync(int skateId);

    // Neue Ausleihe zur Speicherung vormerken
    Task AddAsync(Rental rental);

    // Abgeschlossene Ausleihe zum Löschen vormerken
    void Remove(Rental rental);
}