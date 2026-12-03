namespace backend.Application.Interfaces;

public interface IUnitOfWork
{
    // Änderungen aller beteiligten Repositories speichern
    Task<int> SaveChangesAsync();

    // Gemeinsame Datenbanktransaktion starten
    Task<IAppTransaction> BeginTransactionAsync();
}

// Abstraktion einer Datenbanktransaktion
public interface IAppTransaction : IAsyncDisposable
{
    // Transaktion nach erfolgreicher Speicherung abschließen
    Task CommitAsync();
}