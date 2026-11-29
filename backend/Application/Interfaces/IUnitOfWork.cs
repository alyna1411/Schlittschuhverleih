namespace backend.Application.Interfaces;

public interface IUnitOfWork
{
    // Änderungen aller beteiligten Repositories speichern
    Task<int> SaveChangesAsync();
}