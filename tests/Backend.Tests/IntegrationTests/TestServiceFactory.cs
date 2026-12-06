using backend.Application.Services;
using backend.Infrastructure.Persistence;
using backend.Infrastructure.Repositories;

namespace Backend.Tests.IntegrationTests;

// Erstellt Application-Services mit echten Repository-Implementierungen
// und einem gemeinsamen SkateDbContext
public static class TestServiceFactory
{
    public static StorageService CreateStorageService(SkateDbContext db)
    {
        return new StorageService(
            new StorageRepository(db));
    }

    public static SkateService CreateSkateService(SkateDbContext db)
    {
        return new SkateService(
            new SkateRepository(db),
            new StorageRepository(db),
            new RentalRepository(db),
            new UnitOfWork(db));
    }

    public static RentalService CreateRentalService(
        SkateDbContext context)
    {
        return new RentalService(
            new SkateRepository(context),
            new RentalRepository(context),
            new UnitOfWork(context));
    }
}