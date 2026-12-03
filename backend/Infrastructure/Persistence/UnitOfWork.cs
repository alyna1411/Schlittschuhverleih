using backend.Application.Interfaces;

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

    // Gemeinsame Datenbanktransaktion starten
    public async Task<IAppTransaction> BeginTransactionAsync()
    {
        var transaction =
            await _db.Database.BeginTransactionAsync();

        return new AppTransaction(transaction);
    }
}