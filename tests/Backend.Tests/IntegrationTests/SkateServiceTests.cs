using backend.Application.DTOs.Skates;
using backend.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Backend.Tests.IntegrationTests;

// Integrationstests für die Schlittschuhverwaltung mit SQLite
public class SkateServiceTests
{
    // Neue Schlittschuhe hinzufügen und Bestand in der DB überprüfen
    [Fact]
    public async Task CreateAsync_ShouldSaveSkate()
    {
        await using var database = await TestDatabase.CreateAsync();

        // Regalfach für den Test anlegen
        database.Context.StorageLocations.Add(new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        });

        await database.Context.SaveChangesAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Neuen Schlittschuh über den Service hinzufügen
        var result = await service.CreateAsync(new CreateSkateDto
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            Quantity = 5,
            StorageLocation = "A1.1"
        });

        // Gespeicherten Schlittschuh direkt aus SQLite überprüfen
        var saved = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync();

        Assert.True(saved.Id > 0);
        Assert.Equal(result.Id, saved.Id);
        Assert.Equal("Eiskunstlauf", saved.Type);
        Assert.Equal("Damen", saved.Category);
        Assert.Equal("Weiß", saved.Color);
        Assert.Equal(38, saved.Size);
        Assert.Equal(5, saved.TotalQuantity);
        Assert.Equal(5, saved.AvailableQuantity);
        Assert.Equal("A1.1", result.StorageLocation);
    }

    // Ungültige Schlittschuhdaten serverseitig ablehnen
    [Theory]
    [InlineData("Eiskunstlauf", "Damen", "Schwarz", 38, 5)]
    [InlineData("Eiskunstlauf", "Damen", "Weiß", 56, 5)]
    [InlineData("Eiskunstlauf", "Damen", "Weiß", 38, 11)]
    public async Task CreateAsync_ShouldRejectInvalidSkateData(
        string type,
        string category,
        string color,
        int size,
        int quantity)
    {
        await using var database = await TestDatabase.CreateAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.CreateAsync(new CreateSkateDto
            {
                Type = type,
                Category = category,
                Color = color,
                Size = size,
                Quantity = quantity,
                StorageLocation = "A1.1"
            }));

        Assert.Empty(await database.Context.Skates.ToListAsync());
    }

    // Ungültige oder nicht vorhandene Regalfächer ablehnen
    [Theory]
    [InlineData("D1.1")]
    [InlineData("A1.1")]
    public async Task CreateAsync_ShouldRejectInvalidStorageLocation(
        string code)
    {
        await using var database = await TestDatabase.CreateAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.CreateAsync(new CreateSkateDto
            {
                Type = "Eiskunstlauf",
                Category = "Damen",
                Color = "Weiß",
                Size = 38,
                Quantity = 5,
                StorageLocation = code
            }));

        Assert.Empty(await database.Context.Skates.ToListAsync());
    }

    // Verhindern, dass ein Regalfach über seine Kapazität belegt wird
    [Fact]
    public async Task CreateAsync_ShouldRejectExceededCapacity()
    {
        await using var database = await TestDatabase.CreateAsync();

        // Regalfach mit bereits fünf belegten Plätzen vorbereiten
        var location = new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        };

        database.Context.StorageLocations.Add(location);
        await database.Context.SaveChangesAsync();

        database.Context.Skates.Add(new Skate
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            TotalQuantity = 5,
            AvailableQuantity = 5,
            StorageLocationId = location.Id
        });

        await database.Context.SaveChangesAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Versuchen, sechs weitere Paare im selben Regalfach anzulegen
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CreateAsync(new CreateSkateDto
            {
                Type = "Eishockey",
                Category = "Herren",
                Color = "Rot",
                Size = 42,
                Quantity = 6,
                StorageLocation = "A1.1"
            }));

        // Sicherstellen, dass kein zusätzlicher Eintrag gespeichert wurde
        Assert.Equal(1, await database.Context.Skates.CountAsync());
    }

    // Ausgeliehene Paare bei der Lagerkapazität berücksichtigen
    [Fact]
    public async Task CreateAsync_ShouldIncludeRentedPairsInCapacity()
    {
        await using var database = await TestDatabase.CreateAsync();

        var location = new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        };

        // Acht reservierte Paare, davon sechs ausgeliehen
        database.Context.Skates.Add(new Skate
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            TotalQuantity = 8,
            AvailableQuantity = 2,
            StorageLocationEntity = location
        });

        await database.Context.SaveChangesAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Trotz nur zwei verfügbarer Paare sind acht Plätze reserviert
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CreateAsync(new CreateSkateDto
            {
                Type = "Eishockey",
                Category = "Herren",
                Color = "Rot",
                Size = 42,
                Quantity = 3,
                StorageLocation = "A1.1"
            }));

        Assert.Equal(1, await database.Context.Skates.CountAsync());
    }

    // Doppelte Bestandspositionen auch bei abweichender Schreibweise ablehnen
    [Theory]
    [InlineData("Eiskunstlauf", "Damen", "Weiß", "A1.1")]
    [InlineData(" EISKUNSTLAUF ", "damen", "weiss", "a1.1")]
    public async Task CreateAsync_ShouldRejectDuplicate(
        string type,
        string category,
        string color,
        string code)
    {
        await using var database = await TestDatabase.CreateAsync();

        var location = new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        };

        database.Context.Skates.Add(new Skate
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            TotalQuantity = 4,
            AvailableQuantity = 4,
            StorageLocationEntity = location
        });

        await database.Context.SaveChangesAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        var exception = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CreateAsync(new CreateSkateDto
            {
                Type = type,
                Category = category,
                Color = color,
                Size = 38,
                Quantity = 4,
                StorageLocation = code
            }));

        Assert.Equal(
            "Schlittschuhe existieren bereits im Regalfach.",
            exception.Message);

        Assert.Equal(1, await database.Context.Skates.CountAsync());
    }

    // Identische Schlittschuhmodelle in verschiedenen Regalfächern erlauben
    [Fact]
    public async Task CreateAsync_ShouldAllowSameModelInDifferentLocations()
    {
        await using var database = await TestDatabase.CreateAsync();

        database.Context.StorageLocations.AddRange(
            new StorageLocation
            {
                Code = "A1.1",
                MaxCapacity = 10
            },
            new StorageLocation
            {
                Code = "A1.2",
                MaxCapacity = 10
            });

        await database.Context.SaveChangesAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        var dto = new CreateSkateDto
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            Quantity = 4,
            StorageLocation = "A1.1"
        };

        var first = await service.CreateAsync(dto);

        dto.StorageLocation = "A1.2";

        var second = await service.CreateAsync(dto);

        Assert.NotEqual(first.Id, second.Id);
        Assert.Equal("A1.1", first.StorageLocation);
        Assert.Equal("A1.2", second.StorageLocation);
        Assert.Equal(2, await database.Context.Skates.CountAsync());
    }

    // Eingaben vor der Speicherung vereinheitlichen
    [Fact]
    public async Task CreateAsync_ShouldNormalizeSkateData()
    {
        await using var database = await TestDatabase.CreateAsync();

        database.Context.StorageLocations.Add(new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        });

        await database.Context.SaveChangesAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        await service.CreateAsync(new CreateSkateDto
        {
            Type = " EISKUNSTLAUF ",
            Category = "damen",
            Color = "weiss",
            Size = 38,
            Quantity = 4,
            StorageLocation = "a1.1"
        });

        var saved = await database.Context.Skates
            .AsNoTracking()
            .Include(s => s.StorageLocationEntity)
            .SingleAsync();

        Assert.Equal("Eiskunstlauf", saved.Type);
        Assert.Equal("Damen", saved.Category);
        Assert.Equal("Weiß", saved.Color);
        Assert.Equal("A1.1", saved.StorageLocationEntity.Code);
    }

    // Gespeicherten Schlittschuhbestand inklusive Regalfach abrufen
    [Fact]
    public async Task GetAllAsync_ShouldReturnSavedSkates()
    {
        await using var database = await TestDatabase.CreateAsync();

        var location = new StorageLocation
        {
            Code = "B2.3",
            MaxCapacity = 10
        };

        database.Context.Skates.Add(new Skate
        {
            Type = "Eishockey",
            Category = "Herren",
            Color = "Rot",
            Size = 42,
            TotalQuantity = 5,
            AvailableQuantity = 3,
            StorageLocationEntity = location
        });

        await database.Context.SaveChangesAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        var result = Assert.Single(await service.GetAllAsync());

        Assert.Equal("Eishockey", result.Type);
        Assert.Equal("Herren", result.Category);
        Assert.Equal("Rot", result.Color);
        Assert.Equal(42, result.Size);
        Assert.Equal(5, result.TotalQuantity);
        Assert.Equal(3, result.AvailableQuantity);
        Assert.Equal("B2.3", result.StorageLocation);
    }
}