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

        // Bestand erhöhen oder reduzieren und gespeicherte Mengen überprüfen
    [Theory]
    [InlineData(3, 3, "increase", 8, 6)]
    [InlineData(3, 3, "decrease", 2, 0)]
    [InlineData(5, 4, "decrease", 1, 1)]
    public async Task UpdateQuantityAsync_ShouldSaveChangedQuantity(
        int available,
        int amount,
        string action,
        int expectedTotal,
        int expectedAvailable)
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, available);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Bestandsänderung über den Service durchführen
        var result = await service.UpdateQuantityAsync(
            id,
            new UpdateSkateQuantityDto
            {
                Amount = amount,
                Action = action
            });

        // Zurückgegebene Bestandsdaten überprüfen
        Assert.NotNull(result);
        Assert.Equal(id, result.Id);
        Assert.Equal(expectedTotal, result.TotalQuantity);
        Assert.Equal(expectedAvailable, result.AvailableQuantity);
        Assert.Equal("A1.1", result.StorageLocation);

        // Tatsächlich gespeicherte Bestandsmengen überprüfen
        var saved = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == id);

        Assert.Equal(expectedTotal, saved.TotalQuantity);
        Assert.Equal(expectedAvailable, saved.AvailableQuantity);

        // Anzahl der ausgeliehenen Paare muss unverändert bleiben
        Assert.Equal(
            5 - available,
            saved.TotalQuantity - saved.AvailableQuantity);

        // Gesamtbelegung des Regalfachs einschließlich weiterer Bestände prüfen
        Assert.Equal(
            expectedTotal + 2,
            await database.Context.Skates.SumAsync(s => s.TotalQuantity));
    }

    // Unzulässige Bestandsänderungen verhindern
    [Theory]
    [InlineData(3, 4, "increase")]
    [InlineData(5, 5, "decrease")]
    [InlineData(3, 4, "decrease")]
    public async Task UpdateQuantityAsync_ShouldRejectQuantityConflict(
        int available,
        int amount,
        string action)
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, available);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Bestandsänderung trotz fachlichen Konflikts versuchen
        var exception = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.UpdateQuantityAsync(
                id,
                new UpdateSkateQuantityDto
                {
                    Amount = amount,
                    Action = action
                }));

        // Passende fachliche Fehlermeldung überprüfen
        if (action == "increase")
        {
            Assert.Equal(
                "Das Regalfach hat nicht genügend freie Slots.",
                exception.Message);
        }
        else
        {
            Assert.Equal(
                "Die Menge kann nicht reduziert werden. " +
                "Mindestens ein Paar muss im Gesamtbestand bleiben " +
                "und die Reduktionsmenge darf den verfügbaren " +
                "Bestand nicht überschreiten.",
                exception.Message);
        }

        // Sicherstellen, dass der Bestand unverändert gespeichert bleibt
        var saved = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == id);

        Assert.Equal(5, saved.TotalQuantity);
        Assert.Equal(available, saved.AvailableQuantity);
        Assert.Equal(7, await database.Context.Skates
            .SumAsync(s => s.TotalQuantity));
    }

    // Ungültige Änderungsmenge oder Änderungsart ablehnen
    [Theory]
    [InlineData(0, "increase")]
    [InlineData(-1, "decrease")]
    [InlineData(1, "update")]
    public async Task UpdateQuantityAsync_ShouldRejectInvalidData(
        int amount,
        string action)
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, 5);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Ungültige Bestandsänderung direkt über den Service versuchen
        var exception = await Assert.ThrowsAsync<ArgumentException>(() =>
            service.UpdateQuantityAsync(
                id,
                new UpdateSkateQuantityDto
                {
                    Amount = amount,
                    Action = action
                }));

        Assert.Equal(
            "Ungültige Bestandsänderung.",
            exception.Message);

        // Unveränderten Datenbankbestand überprüfen
        var saved = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == id);

        Assert.Equal(5, saved.TotalQuantity);
        Assert.Equal(5, saved.AvailableQuantity);
    }

    // Bei einer unbekannten Bestands-ID keinen Bestand zurückgeben
    [Fact]
    public async Task UpdateQuantityAsync_ShouldReturnNullForUnknownId()
    {
        await using var database = await TestDatabase.CreateAsync();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        var result = await service.UpdateQuantityAsync(
            99999,
            new UpdateSkateQuantityDto
            {
                Amount = 1,
                Action = "increase"
            });

        Assert.Null(result);
        Assert.Empty(await database.Context.Skates.ToListAsync());
    }

    // Gemeinsame Testdaten für Bestandsänderungen vorbereiten
    private static async Task<int> PrepareQuantityTestAsync(
        TestDatabase database,
        int available)
    {
        // Regalfach mit zehn reservierbaren Plätzen vorbereiten
        var location = new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        };

        // Zu verändernden Bestand mit fünf Paaren vorbereiten
        var skate = new Skate
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            TotalQuantity = 5,
            AvailableQuantity = available,
            StorageLocationEntity = location
        };

        // Weiteren Bestand im selben Regalfach vorbereiten
        var otherSkate = new Skate
        {
            Type = "Eishockey",
            Category = "Herren",
            Color = "Rot",
            Size = 42,
            TotalQuantity = 2,
            AvailableQuantity = 2,
            StorageLocationEntity = location
        };

        database.Context.Skates.AddRange(skate, otherSkate);
        await database.Context.SaveChangesAsync();

        // Erneutes Laden der Entitäten über das Repository erzwingen
        database.Context.ChangeTracker.Clear();

        return skate.Id;
    }
}