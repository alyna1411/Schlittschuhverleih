using backend.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace backend.Infrastructure.Persistence;

public class SkateDbContext : DbContext
{
    public SkateDbContext(DbContextOptions<SkateDbContext> options)
        : base(options)
    {
    }

    // Registrierte Entität: StorageLocation
    public DbSet<StorageLocation> StorageLocations =>
        Set<StorageLocation>();

    // Registrierte Entität: Skate
    public DbSet<Skate> Skates =>
        Set<Skate>();

    // Registrierte Entität: Rental
    public DbSet<Rental> Rentals =>
        Set<Rental>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Standardkonfiguration von EF Core übernehmen
        base.OnModelCreating(modelBuilder);

        // Entity-Konfigurationsklassen automatisch laden
        modelBuilder.ApplyConfigurationsFromAssembly(
            typeof(SkateDbContext).Assembly
        );
    }
}