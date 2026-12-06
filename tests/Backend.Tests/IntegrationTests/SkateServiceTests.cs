using backend.Application.DTOs.Skates;
using backend.Application.Exceptions;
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

        await Assert.ThrowsAsync<ApplicationValidationException>(() =>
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

        await Assert.ThrowsAsync<ApplicationValidationException>(() =>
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
        await Assert.ThrowsAsync<ConflictException>(() =>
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
        await Assert.ThrowsAsync<ConflictException>(() =>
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

        var exception = await Assert.ThrowsAsync<ConflictException>(() =>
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
        var exception = await Assert.ThrowsAsync<ConflictException>(() =>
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
        var exception = await Assert.ThrowsAsync<ApplicationValidationException>(() =>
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
    
    // Lagerort wechseln und unveränderte Bestandsdaten überprüfen
    [Theory]
    [InlineData(5, 0, "B1.1")]
    [InlineData(3, 5, "B1.1")]
    [InlineData(0, 0, " b1.1 ")]
    public async Task UpdateStorageAsync_ShouldSaveChangedStorage(
        int available,
        int targetOccupied,
        string targetCode)
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareStorageTestAsync(
            database, available, targetOccupied);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Lagerortwechsel über den Service durchführen
        var result = await service.UpdateStorageAsync(
            id,
            new UpdateSkateStorageDto
            {
                StorageLocation = targetCode
            });

        // Zurückgegebene Bestandsdaten überprüfen
        Assert.NotNull(result);
        Assert.Equal(id, result.Id);
        Assert.Equal("Eiskunstlauf", result.Type);
        Assert.Equal("Damen", result.Category);
        Assert.Equal("Weiß", result.Color);
        Assert.Equal(38, result.Size);
        Assert.Equal(5, result.TotalQuantity);
        Assert.Equal(available, result.AvailableQuantity);
        Assert.Equal("B1.1", result.StorageLocation);

        // Tatsächlich gespeicherten Lagerort und Bestandsmengen überprüfen
        var saved = await database.Context.Skates
            .AsNoTracking()
            .Include(s => s.StorageLocationEntity)
            .SingleAsync(s => s.Id == id);

        Assert.Equal("B1.1", saved.StorageLocationEntity.Code);
        Assert.Equal(5, saved.TotalQuantity);
        Assert.Equal(available, saved.AvailableQuantity);

        // Anzahl der ausgeliehenen Paare muss unverändert bleiben
        Assert.Equal(
            5 - available,
            saved.TotalQuantity - saved.AvailableQuantity);

        // Aktualisierte Belegung des Quell- und Zielregalfachs überprüfen
        await AssertStorageOccupancyAsync(
            database, 5, targetOccupied + 5);
    }

    // Gesamten Bestand einschließlich ausgeliehener Paare berücksichtigen
    [Fact]
    public async Task UpdateStorageAsync_ShouldRejectExceededCapacity()
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareStorageTestAsync(
            database, available: 3, targetOccupied: 6);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Drei verfügbare Paare würden passen, der Gesamtbestand jedoch nicht
        var exception = await Assert.ThrowsAsync<ConflictException>(() =>
            service.UpdateStorageAsync(
                id,
                new UpdateSkateStorageDto
                {
                    StorageLocation = "B1.1"
                }));

        Assert.Equal(
            "Das Regalfach hat nicht genügend freie Slots.",
            exception.Message);

        // Ursprünglichen Lagerort und unveränderte Mengen überprüfen
        await AssertOriginalStorageAsync(database, id, 3);

        await AssertStorageOccupancyAsync(database, 10, 6);
    }

    // Identische Schlittschuhkombination im Zielregalfach verhindern
    [Fact]
    public async Task UpdateStorageAsync_ShouldRejectDuplicate()
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareStorageTestAsync(
            database,
            available: 5,
            targetOccupied: 5,
            duplicate: true);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Lagerortwechsel trotz identischem Bestand im Zielregalfach versuchen
        var exception = await Assert.ThrowsAsync<ConflictException>(() =>
            service.UpdateStorageAsync(
                id,
                new UpdateSkateStorageDto
                {
                    StorageLocation = "B1.1"
                }));

        Assert.Equal(
            "Schlittschuhe existieren bereits im Regalfach.",
            exception.Message);

        // Sicherstellen, dass kein Bestand verschoben oder zusammengeführt wurde
        await AssertOriginalStorageAsync(database, id, 5);

        Assert.Equal(3, await database.Context.Skates.CountAsync());

        await AssertStorageOccupancyAsync(database, 10, 5);
    }

    // Wechsel in dasselbe Regalfach ohne Kapazitätskonflikt ermöglichen
    [Fact]
    public async Task UpdateStorageAsync_ShouldAllowSameStorageLocation()
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareStorageTestAsync(
            database, available: 3, targetOccupied: 0);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Quellregalfach ist bereits vollständig belegt
        var result = await service.UpdateStorageAsync(
            id,
            new UpdateSkateStorageDto
            {
                StorageLocation = "A1.1"
            });

        Assert.NotNull(result);
        Assert.Equal(id, result.Id);
        Assert.Equal("A1.1", result.StorageLocation);
        Assert.Equal(5, result.TotalQuantity);
        Assert.Equal(3, result.AvailableQuantity);

        await AssertOriginalStorageAsync(database, id, 3);

        await AssertStorageOccupancyAsync(database, 10, 0);
    }

    // Ungültige Zielregalfachcodes auf Serviceebene ablehnen
    [Theory]
    [InlineData("D1.1")]
    [InlineData("")]
    [InlineData(null)]
    public async Task UpdateStorageAsync_ShouldRejectInvalidStorageCode(
        string? code)
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareStorageTestAsync(
            database, available: 5, targetOccupied: 0);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        var exception = await Assert.ThrowsAsync<ApplicationValidationException>(() =>
            service.UpdateStorageAsync(
                id,
                new UpdateSkateStorageDto
                {
                    StorageLocation = code!
                }));

        Assert.Equal(
            "Ungültiger Regalfachcode.",
            exception.Message);

        await AssertOriginalStorageAsync(database, id, 5);

        await AssertStorageOccupancyAsync(database, 10, 0);
    }

    // Formal gültiges, aber nicht vorhandenes Zielregalfach ablehnen
    [Fact]
    public async Task UpdateStorageAsync_ShouldRejectUnknownStorageLocation()
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareStorageTestAsync(
            database, available: 5, targetOccupied: 0);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        var exception = await Assert.ThrowsAsync<ApplicationValidationException>(() =>
            service.UpdateStorageAsync(
                id,
                new UpdateSkateStorageDto
                {
                    StorageLocation = "C1.1"
                }));

        Assert.Equal(
            "Zielregalfach existiert nicht.",
            exception.Message);

        await AssertOriginalStorageAsync(database, id, 5);

        await AssertStorageOccupancyAsync(database, 10, 0);
    }

    // Bei einer unbekannten Bestands-ID keinen Bestand zurückgeben
    [Fact]
    public async Task UpdateStorageAsync_ShouldReturnNullForUnknownId()
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareStorageTestAsync(
            database, available: 5, targetOccupied: 0);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        var result = await service.UpdateStorageAsync(
            99999,
            new UpdateSkateStorageDto
            {
                StorageLocation = "B1.1"
            });

        Assert.Null(result);

        await AssertOriginalStorageAsync(database, id, 5);

        Assert.Equal(2, await database.Context.Skates.CountAsync());

        await AssertStorageOccupancyAsync(database, 10, 0);
    }

    // Vollständig verfügbaren Bestand löschen und Lagerkapazität freigeben
    [Fact]
    public async Task DeleteAsync_ShouldRemoveSkate()
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, 5);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        // Bestand über den Service löschen
        bool result = await service.DeleteAsync(id);

        Assert.True(result);

        database.Context.ChangeTracker.Clear();

        // Gelöschter Bestand darf nicht mehr existieren
        Assert.False(await database.Context.Skates
            .AnyAsync(s => s.Id == id));

        // Weiterer Bestand und Regalfach müssen erhalten bleiben
        var remaining = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync();

        Assert.Equal(2, remaining.TotalQuantity);
        Assert.Equal(2, remaining.AvailableQuantity);

        Assert.Single(await database.Context.StorageLocations
            .ToListAsync());

        // Freigegebene Lagerkapazität über den StorageService überprüfen
        var storageService = TestServiceFactory.CreateStorageService(
            database.Context);

        var location = Assert.Single(await storageService.GetAllAsync());

        Assert.Equal("A1.1", location.Code);
        Assert.Equal(2, location.OccupiedPairs);
        Assert.Equal(8, location.FreeCapacity);
    }

    // Bei einer unbekannten Bestands-ID keine Löschung durchführen
    [Fact]
    public async Task DeleteAsync_ShouldReturnFalseForUnknownId()
    {
        await using var database = await TestDatabase.CreateAsync();

        await PrepareQuantityTestAsync(database, 5);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        bool result = await service.DeleteAsync(99999);

        Assert.False(result);
        Assert.Equal(2, await database.Context.Skates.CountAsync());
    }

    // Löschung bei nicht vollständig verfügbarem Bestand verhindern
    [Theory]
    [InlineData(0)]
    [InlineData(4)]
    public async Task DeleteAsync_ShouldRejectUnavailableSkate(
        int available)
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, available);

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        var exception = await Assert.ThrowsAsync<ConflictException>(() =>
            service.DeleteAsync(id));

        Assert.Equal(
            "Schlittschuhe können nur gelöscht werden, " +
            "wenn alle Paare verfügbar sind.",
            exception.Message);

        database.Context.ChangeTracker.Clear();

        // Unveränderten Datenbankbestand überprüfen
        var saved = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == id);

        Assert.Equal(5, saved.TotalQuantity);
        Assert.Equal(available, saved.AvailableQuantity);
        Assert.Equal(2, await database.Context.Skates.CountAsync());
    }

    // Löschung bei aktiver Ausleihe trotz vollständiger Verfügbarkeit verhindern
    [Fact]
    public async Task DeleteAsync_ShouldRejectActiveRentals()
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, 5);

        // Inkonsistenten Zustand mit vollständig verfügbarem Bestand
        // und einer weiterhin aktiven Ausleihe erzeugen
        database.Context.Rentals.Add(new Rental
        {
            SkateId = id,
            RentedAt = DateTime.UtcNow,
            ReturnCode = "ABCD-EFGH"
        });

        await database.Context.SaveChangesAsync();

        database.Context.ChangeTracker.Clear();

        var service = TestServiceFactory.CreateSkateService(
            database.Context);

        var exception = await Assert.ThrowsAsync<ConflictException>(() =>
            service.DeleteAsync(id));

        Assert.Equal(
            "Schlittschuhe können nicht gelöscht werden, " +
            "solange noch aktive Ausleihen vorhanden sind.",
            exception.Message);

        database.Context.ChangeTracker.Clear();

        // Bestand und aktive Ausleihe müssen erhalten bleiben
        var saved = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == id);

        Assert.Equal(5, saved.TotalQuantity);
        Assert.Equal(5, saved.AvailableQuantity);

        var rental = await database.Context.Rentals
            .AsNoTracking()
            .SingleAsync();

        Assert.Equal(id, rental.SkateId);
        Assert.Equal("ABCD-EFGH", rental.ReturnCode);
    }

    // Ungültige Bestandsmengen durch den Check Constraint verhindern
    [Theory]
    [InlineData(0, 0)]
    [InlineData(5, -1)]
    [InlineData(5, 6)]
    public async Task Database_ShouldRejectInvalidQuantities(
        int total,
        int available)
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, 5);

        var skate = await database.Context.Skates
            .SingleAsync(s => s.Id == id);

        // Fachliche Validierung bewusst umgehen
        skate.TotalQuantity = total;
        skate.AvailableQuantity = available;

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            database.Context.SaveChangesAsync());

        Assert.Contains(
            "CK_Skates_Quantities",
            exception.InnerException?.Message ?? string.Empty);

        database.Context.ChangeTracker.Clear();

        // Ursprüngliche Bestandsmengen müssen erhalten bleiben
        var saved = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == id);

        Assert.Equal(5, saved.TotalQuantity);
        Assert.Equal(5, saved.AvailableQuantity);
    }

    // Unzulässige Schuhgrößen auf Datenbankebene verhindern
    [Theory]
    [InlineData(19)]
    [InlineData(56)]
    public async Task Database_ShouldRejectInvalidSize(int size)
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, 5);

        var skate = await database.Context.Skates
            .SingleAsync(s => s.Id == id);

        skate.Size = size;

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            database.Context.SaveChangesAsync());

        Assert.Contains(
            "CK_Skates_Size",
            exception.InnerException?.Message ?? string.Empty);

        database.Context.ChangeTracker.Clear();

        var saved = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == id);

        Assert.Equal(38, saved.Size);
    }

    // Ungültige Modellkombinationen auf Datenbankebene verhindern
    [Theory]
    [InlineData("Eiskunstlauf", "Damen", "Schwarz")]
    [InlineData("Eiskunstlauf", "Herren", "Weiß")]
    [InlineData("Eiskunstlauf", "Kinder", "Rot")]
    [InlineData("Eishockey", "Unisex", "Rot")]
    [InlineData("Eishockey", "Herren", "Blau")]
    [InlineData("Freizeit", "Damen", "Blau")]
    [InlineData("Freizeit", "Unisex", "Rot")]
    [InlineData("Unbekannt", "Unisex", "Blau")]
    public async Task Database_ShouldRejectInvalidCombination(
        string type,
        string category,
        string color)
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, 5);

        var skate = await database.Context.Skates
            .SingleAsync(s => s.Id == id);

        skate.Type = type;
        skate.Category = category;
        skate.Color = color;

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            database.Context.SaveChangesAsync());

        Assert.Contains(
            "CK_Skates_Combination",
            exception.InnerException?.Message ?? string.Empty);

        database.Context.ChangeTracker.Clear();

        var saved = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == id);

        Assert.Equal("Eiskunstlauf", saved.Type);
        Assert.Equal("Damen", saved.Category);
        Assert.Equal("Weiß", saved.Color);
    }

    // Doppelte Bestandspositionen durch den Datenbankindex verhindern
    [Fact]
    public async Task Database_ShouldRejectDuplicateSkate()
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, 5);

        var original = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == id);

        database.Context.Skates.Add(new Skate
        {
            Type = original.Type,
            Category = original.Category,
            Color = original.Color,
            Size = original.Size,
            TotalQuantity = 1,
            AvailableQuantity = 1,
            StorageLocationId = original.StorageLocationId
        });

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            database.Context.SaveChangesAsync());

        Assert.Contains(
            "UNIQUE constraint failed",
            exception.InnerException?.Message ?? string.Empty);

        database.Context.ChangeTracker.Clear();

        Assert.Equal(2, await database.Context.Skates.CountAsync());
    }

    // Direkte Löschung eines Bestands mit aktiver Ausleihe verhindern
    [Fact]
    public async Task Database_ShouldRejectSkateDeletionWithActiveRental()
    {
        await using var database = await TestDatabase.CreateAsync();

        int id = await PrepareQuantityTestAsync(database, 4);

        database.Context.Rentals.Add(new Rental
        {
            SkateId = id,
            RentedAt = DateTime.UtcNow,
            ReturnCode = "ABCD-EFGH"
        });

        await database.Context.SaveChangesAsync();

        // Navigationseigenschaften und verfolgte Entitäten entfernen
        database.Context.ChangeTracker.Clear();

        var skate = await database.Context.Skates
            .SingleAsync(s => s.Id == id);

        // Löschprüfung des Application-Service bewusst umgehen
        database.Context.Skates.Remove(skate);

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            database.Context.SaveChangesAsync());

        Assert.Contains(
            "FOREIGN KEY constraint failed",
            exception.InnerException?.Message ?? string.Empty);

        database.Context.ChangeTracker.Clear();

        Assert.True(await database.Context.Skates
            .AnyAsync(s => s.Id == id));

        Assert.Single(await database.Context.Rentals.ToListAsync());
    }

    // Gemeinsame Testdaten für Lagerortwechsel vorbereiten
    private static async Task<int> PrepareStorageTestAsync(
        TestDatabase database,
        int available,
        int targetOccupied,
        bool duplicate = false)
    {
        // Quell- und Zielregalfach vorbereiten
        var source = new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        };

        var target = new StorageLocation
        {
            Code = "B1.1",
            MaxCapacity = 10
        };

        database.Context.StorageLocations.AddRange(source, target);

        // Zu verschiebenden Bestand vorbereiten
        var skate = new Skate
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            TotalQuantity = 5,
            AvailableQuantity = available,
            StorageLocationEntity = source
        };

        // Weiteren Bestand im Quellregalfach vorbereiten
        var otherSkate = new Skate
        {
            Type = "Eishockey",
            Category = "Herren",
            Color = "Rot",
            Size = 42,
            TotalQuantity = 5,
            AvailableQuantity = 5,
            StorageLocationEntity = source
        };

        database.Context.Skates.AddRange(skate, otherSkate);

        // Zielregalfach bei Bedarf mit einem weiteren Bestand belegen
        if (targetOccupied > 0)
        {
            database.Context.Skates.Add(new Skate
            {
                Type = duplicate ? "Eiskunstlauf" : "Freizeit",
                Category = duplicate ? "Damen" : "Unisex",
                Color = duplicate ? "Weiß" : "Blau",
                Size = duplicate ? 38 : 40,
                TotalQuantity = targetOccupied,
                AvailableQuantity = targetOccupied,
                StorageLocationEntity = target
            });
        }

        await database.Context.SaveChangesAsync();

        // Erneutes Laden der Entitäten über das Repository erzwingen
        database.Context.ChangeTracker.Clear();

        return skate.Id;
    }

    // Ursprünglichen Lagerort und unveränderte Bestandsmengen überprüfen
    private static async Task AssertOriginalStorageAsync(
        TestDatabase database,
        int id,
        int available)
    {
        var saved = await database.Context.Skates
            .AsNoTracking()
            .Include(s => s.StorageLocationEntity)
            .SingleAsync(s => s.Id == id);

        Assert.Equal("A1.1", saved.StorageLocationEntity.Code);
        Assert.Equal(5, saved.TotalQuantity);
        Assert.Equal(available, saved.AvailableQuantity);
    }

    // Tatsächliche Lagerbelegung direkt aus der Datenbank überprüfen
    private static async Task AssertStorageOccupancyAsync(
        TestDatabase database,
        int expectedSource,
        int expectedTarget)
    {
        int sourceOccupied = await database.Context.Skates
            .Where(s => s.StorageLocationEntity.Code == "A1.1")
            .SumAsync(s => s.TotalQuantity);

        int targetOccupied = await database.Context.Skates
            .Where(s => s.StorageLocationEntity.Code == "B1.1")
            .SumAsync(s => s.TotalQuantity);

        Assert.Equal(expectedSource, sourceOccupied);
        Assert.Equal(expectedTarget, targetOccupied);

        Assert.Equal(
            expectedSource + expectedTarget,
            await database.Context.Skates.SumAsync(s => s.TotalQuantity));
    }
}