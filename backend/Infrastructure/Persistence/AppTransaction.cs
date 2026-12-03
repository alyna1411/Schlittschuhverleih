using backend.Application.Interfaces;
using Microsoft.EntityFrameworkCore.Storage;

namespace backend.Infrastructure.Persistence;

public class AppTransaction : IAppTransaction
{
    private readonly IDbContextTransaction _transaction;

    public AppTransaction(IDbContextTransaction transaction)
    {
        _transaction = transaction;
    }

    // Transaktion erfolgreich abschließen
    public async Task CommitAsync()
    {
        await _transaction.CommitAsync();
    }

    // Transaktion freigeben
    // Ohne erfolgreichen Commit werden unbestätigte Änderungen zurückgerollt
    public async ValueTask DisposeAsync()
    {
        await _transaction.DisposeAsync();
    }
}