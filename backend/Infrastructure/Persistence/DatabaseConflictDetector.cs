using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace backend.Infrastructure.Persistence;

// Erkennt technische Konflikte bei konkurrierenden Datenbankzugriffen
public static class DatabaseConflictDetector
{
    // SQLite-Fehlercodes für blockierte und gesperrte Datenbankzugriffe
    private const int SqliteBusy = 5;
    private const int SqliteLocked = 6;

    // Datenbankkonflikte auch innerhalb verschachtelter Exceptions erkennen
    public static bool IsConflict(Exception exception)
    {
        Exception? current = exception;

        while (current is not null)
        {
            // Konkurrierende Änderungen durch EF Core erkennen
            if (current is DbUpdateConcurrencyException)
            {
                return true;
            }

            // Vorübergehend blockierte oder gesperrte SQLite-Zugriffe erkennen
            if (current is SqliteException sqliteException &&
                sqliteException.SqliteErrorCode is SqliteBusy or SqliteLocked)
            {
                return true;
            }

            current = current.InnerException;
        }

        return false;
    }
}