using System.Data;
using backend.Application.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace backend.Infrastructure.Persistence;

public class UnitOfWork : IUnitOfWork
{
    private readonly SkateDbContext _db;

    public UnitOfWork(SkateDbContext db)
    {
        _db = db;
    }

    // Änderungen aller beteiligten Repositories speichern
    public async Task<int> SaveChangesAsync()
    {
        return await _db.SaveChangesAsync();
    }

    // Gemeinsame serialisierbare Datenbanktransaktion starten
    // Konkurrierende Schreibvorgänge werden durch die Datenbank koordiniert
    public async Task<IAppTransaction> BeginTransactionAsync()
    {
        var transaction =
            await _db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        return new AppTransaction(transaction);
    }
}