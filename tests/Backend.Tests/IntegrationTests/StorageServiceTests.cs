using backend.Domain.Entities;
using backend.Infrastructure.Persistence.Seed;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Backend.Tests.IntegrationTests;

// Integrationstests für die Lagerverwaltung
public class StorageServiceTests
{
    // Seeder erzeugt alle 27 Regalfächer
    [Fact]
    public async Task Seeder_ShouldCreateAllStorageLocations()
    {
        await using var db = await TestDatabase.CreateAsync();

        await StorageLocationSeeder.SeedAsync(db.Context);

        var locations = await db.Context.StorageLocations.ToListAsync();

        Assert.Equal(27, locations.Count);
        Assert.Equal(27, locations.Select(r => r.Code).Distinct().Count());
        Assert.All(locations, r => Assert.Equal(10, r.MaxCapacity));
    }

    // Wiederholtes Seeding erzeugt keine Duplikate
    [Fact]
    public async Task Seeder_ShouldNotCreateDuplicates()
    {
        await using var db = await TestDatabase.CreateAsync();

        await StorageLocationSeeder.SeedAsync(db.Context);
        await StorageLocationSeeder.SeedAsync(db.Context);

        Assert.Equal(27, await db.Context.StorageLocations.CountAsync());
    }

    // Service liefert alle Regalfächer mit korrekter Kapazität
    [Fact]
    public async Task GetAllAsync_ShouldReturnAllStorageLocations()
    {
        await using var db = await TestDatabase.CreateAsync();

        await StorageLocationSeeder.SeedAsync(db.Context);

        var service = TestServiceFactory.CreateStorageService(db.Context);

        var locations = await service.GetAllAsync();

        var expectedCodes =
            (from letter in "ABC"
             from row in Enumerable.Range(1, 3)
             from column in Enumerable.Range(1, 3)
             select $"{letter}{row}.{column}").ToList();

        Assert.Equal(27, locations.Count);
        Assert.Equal(expectedCodes, locations.Select(r => r.Code));

        Assert.All(locations, location =>
        {
            Assert.Equal(10, location.MaxCapacity);
            Assert.Equal(0, location.OccupiedPairs);
            Assert.Equal(10, location.FreeCapacity);
        });
    }

    // Tatsächliche Lagerbelegung einschließlich ausgeliehener Paare berechnen
    [Fact]
    public async Task GetAllAsync_ShouldReturnCorrectOccupancy()
    {
        await using var db = await TestDatabase.CreateAsync();

        // Regalfach für den Test vorbereiten
        var location = new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        };

        // Unterschiedliche Bestandspositionen im selben Regalfach anlegen
        db.Context.Skates.AddRange(
            new Skate
            {
                Type = "Eiskunstlauf",
                Category = "Damen",
                Color = "Weiß",
                Size = 38,
                TotalQuantity = 4,
                AvailableQuantity = 2,
                StorageLocationEntity = location
            },
            new Skate
            {
                Type = "Eishockey",
                Category = "Herren",
                Color = "Rot",
                Size = 42,
                TotalQuantity = 3,
                AvailableQuantity = 3,
                StorageLocationEntity = location
            });

        await db.Context.SaveChangesAsync();

        var service = TestServiceFactory.CreateStorageService(db.Context);

        var result = Assert.Single(await service.GetAllAsync());

        // Reservierte statt ausschließlich verfügbare Paare berücksichtigen
        Assert.Equal("A1.1", result.Code);
        Assert.Equal(10, result.MaxCapacity);
        Assert.Equal(7, result.OccupiedPairs);
        Assert.Equal(3, result.FreeCapacity);
    }

    // Ungültige Regalfachcodes auf Datenbankebene verhindern
    [Theory]
    [InlineData("D1.1")]
    [InlineData("A4.1")]
    [InlineData("A1.0")]
    [InlineData("A11")]
    public async Task Database_ShouldRejectInvalidStorageCode(
        string code)
    {
        await using var db = await TestDatabase.CreateAsync();

        db.Context.StorageLocations.Add(new StorageLocation
        {
            Code = code,
            MaxCapacity = 10
        });

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            db.Context.SaveChangesAsync());

        Assert.Contains(
            "CK_StorageLocations_Code",
            exception.InnerException?.Message ?? string.Empty);

        db.Context.ChangeTracker.Clear();

        Assert.Empty(await db.Context.StorageLocations.ToListAsync());
    }

    // Ungültige Regalfachkapazität auf Datenbankebene verhindern
    [Fact]
    public async Task Database_ShouldRejectInvalidMaxCapacity()
    {
        await using var db = await TestDatabase.CreateAsync();

        var location = new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        };

        db.Context.StorageLocations.Add(location);
        await db.Context.SaveChangesAsync();

        // Bereits gespeicherte Kapazität auf einen ungültigen Wert setzen
        location.MaxCapacity = 0;

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            db.Context.SaveChangesAsync());

        Assert.Contains(
            "CK_StorageLocations_MaxCapacity",
            exception.InnerException?.Message ?? string.Empty);

        db.Context.ChangeTracker.Clear();

        var saved = await db.Context.StorageLocations
            .AsNoTracking()
            .SingleAsync();

        Assert.Equal(10, saved.MaxCapacity);
    }

    // Doppelte Regalfachcodes durch den Datenbankindex verhindern
    [Fact]
    public async Task Database_ShouldRejectDuplicateStorageCode()
    {
        await using var db = await TestDatabase.CreateAsync();

        db.Context.StorageLocations.Add(new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        });

        await db.Context.SaveChangesAsync();

        db.Context.StorageLocations.Add(new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        });

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            db.Context.SaveChangesAsync());

        Assert.Contains(
            "UNIQUE constraint failed",
            exception.InnerException?.Message ?? string.Empty);

        db.Context.ChangeTracker.Clear();

        Assert.Single(await db.Context.StorageLocations.ToListAsync());
    }

    // Direkte Löschung eines belegten Regalfachs verhindern
    [Fact]
    public async Task Database_ShouldRejectOccupiedStorageDeletion()
    {
        await using var db = await TestDatabase.CreateAsync();

        var location = new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        };

        db.Context.Skates.Add(new Skate
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            TotalQuantity = 4,
            AvailableQuantity = 4,
            StorageLocationEntity = location
        });

        await db.Context.SaveChangesAsync();

        // Verfolgte Entitäten entfernen und nur das Regalfach laden
        db.Context.ChangeTracker.Clear();

        var savedLocation = await db.Context.StorageLocations
            .SingleAsync();

        db.Context.StorageLocations.Remove(savedLocation);

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            db.Context.SaveChangesAsync());

        Assert.Contains(
            "FOREIGN KEY constraint failed",
            exception.InnerException?.Message ?? string.Empty);

        db.Context.ChangeTracker.Clear();

        Assert.Single(await db.Context.StorageLocations.ToListAsync());
        Assert.Single(await db.Context.Skates.ToListAsync());
    }
}