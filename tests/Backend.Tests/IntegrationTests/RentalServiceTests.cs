using backend.Application.DTOs.Rentals;
using backend.Application.Exceptions;
using backend.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using backend.Infrastructure.Persistence;
using Xunit;

namespace Backend.Tests.IntegrationTests;

// Integrationstests für die Ausleihverwaltung mit SQLite
public class RentalServiceTests
{
    // Schlittschuh ausleihen und verfügbaren Bestand reduzieren
    [Theory]
    [InlineData(5)]
    [InlineData(1)]
    public async Task CreateAsync_ShouldCreateRentalAndReduceAvailability(
        int available)
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, available);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        // Ein Paar über den Service ausleihen
        var result = await service.CreateAsync(new CreateRentalDto
        {
            SkateId = skateId
        });

        // Zurückgegebene Ausleihdaten überprüfen
        Assert.True(result.Id > 0);
        Assert.Equal(skateId, result.SkateId);
        Assert.Equal("Eiskunstlauf", result.Type);
        Assert.Equal("Damen", result.Category);
        Assert.Equal("Weiß", result.Color);
        Assert.Equal(38, result.Size);
        Assert.Equal(DateTimeKind.Utc, result.RentedAt.Kind);

        Assert.Matches(
            @"^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$",
            result.ReturnCode);

        // Tatsächlich gespeicherte Ausleihe überprüfen
        var savedRental = await database.Context.Rentals
            .AsNoTracking()
            .SingleAsync(r => r.Id == result.Id);

        Assert.Equal(skateId, savedRental.SkateId);
        Assert.Equal(result.ReturnCode, savedRental.ReturnCode);
        Assert.Equal(result.RentedAt, savedRental.RentedAt);

        // Reduzierten Bestand und Anzahl aktiver Ausleihen überprüfen
        await AssertRentalStateAsync(
            database,
            skateId,
            available - 1);
    }

    // Mehrere Ausleihen desselben Bestands mit individuellen Codes ermöglichen
    [Fact]
    public async Task CreateAsync_ShouldGenerateUniqueReturnCodes()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 5);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        var dto = new CreateRentalDto
        {
            SkateId = skateId
        };

        // Zwei Paare desselben Bestands ausleihen
        var first = await service.CreateAsync(dto);
        var second = await service.CreateAsync(dto);

        // Unterschiedliche Ausleih-IDs und Rückgabecodes überprüfen
        Assert.NotEqual(first.Id, second.Id);
        Assert.NotEqual(first.ReturnCode, second.ReturnCode);

        Assert.Matches(
            @"^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$",
            first.ReturnCode);

        Assert.Matches(
            @"^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$",
            second.ReturnCode);

        // Gespeicherte Rückgabecodes auf Eindeutigkeit überprüfen
        var returnCodes = await database.Context.Rentals
            .AsNoTracking()
            .Select(r => r.ReturnCode)
            .ToListAsync();

        Assert.Equal(2, returnCodes.Count);
        Assert.Equal(2, returnCodes.Distinct().Count());
        Assert.Contains(first.ReturnCode, returnCodes);
        Assert.Contains(second.ReturnCode, returnCodes);

        await AssertRentalStateAsync(database, skateId, 3);
    }

    // Ausleihe verhindern, wenn kein Paar mehr verfügbar ist
    [Fact]
    public async Task CreateAsync_ShouldRejectUnavailableSkate()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 0);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        // Ausleihe trotz fehlender Verfügbarkeit versuchen
        var exception = await Assert.ThrowsAsync<ConflictException>(() =>
            service.CreateAsync(new CreateRentalDto
            {
                SkateId = skateId
            }));

        Assert.Equal(
            "Schlittschuhe aktuell nicht verfügbar.",
            exception.Message);

        // Bestand und vorhandene Ausleihen müssen unverändert bleiben
        await AssertRentalStateAsync(database, skateId, 0);
    }

    // Ausleihe eines nicht vorhandenen Schlittschuhbestands ablehnen
    [Fact]
    public async Task CreateAsync_ShouldRejectUnknownSkate()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 5);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        var exception = await Assert.ThrowsAsync<ApplicationValidationException>(() =>
            service.CreateAsync(new CreateRentalDto
            {
                SkateId = 99999
            }));

        Assert.Equal(
            "Schlittschuhe existieren nicht.",
            exception.Message);

        // Vorhandenen Bestand unverändert lassen
        await AssertRentalStateAsync(database, skateId, 5);
    }

    // Ungültige Schlittschuh-IDs auf Serviceebene ablehnen
    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task CreateAsync_ShouldRejectInvalidSkateId(
        int invalidId)
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 5);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        var exception = await Assert.ThrowsAsync<ApplicationValidationException>(() =>
            service.CreateAsync(new CreateRentalDto
            {
                SkateId = invalidId
            }));

        Assert.Equal(
            "Ungültige Schlittschuh-ID.",
            exception.Message);

        await AssertRentalStateAsync(database, skateId, 5);
    }

    // Bei fehlenden aktiven Ausleihen eine leere Liste zurückgeben
    [Fact]
    public async Task GetAllAsync_ShouldReturnEmptyList()
    {
        await using var database = await TestDatabase.CreateAsync();

        await PrepareRentalTestAsync(database, 5);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        var result = await service.GetAllAsync();

        Assert.Empty(result);
    }

    // Aktive Ausleihen mit Modellinformationen und eindeutiger Sortierung abrufen
    [Fact]
    public async Task GetAllAsync_ShouldReturnSortedRentals()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 2);

        // Vorbereitete Ausleihen für den Sortiertest laden
        var rentals = await database.Context.Rentals
            .OrderBy(r => r.Id)
            .ToListAsync();

        var timestamp = new DateTime(
            2026, 1, 1, 10, 0, 0, DateTimeKind.Utc);

        // Zwei identische Zeitpunkte und einen neueren Zeitpunkt festlegen
        rentals[0].RentedAt = timestamp.AddMinutes(1);
        rentals[1].RentedAt = timestamp;
        rentals[2].RentedAt = timestamp;

        await database.Context.SaveChangesAsync();

        // Erneutes Laden der Ausleihen und Navigationseigenschaften erzwingen
        database.Context.ChangeTracker.Clear();

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        var result = await service.GetAllAsync();

        // Nach Ausleihzeitpunkt und bei Gleichstand nach ID sortieren
        Assert.Equal(3, result.Count);
        Assert.Equal(rentals[0].Id, result[0].Id);
        Assert.Equal(rentals[2].Id, result[1].Id);
        Assert.Equal(rentals[1].Id, result[2].Id);

        // Vollständiges DTO-Mapping einschließlich UTC-Kennzeichnung prüfen
        foreach (var rental in result)
        {
            var original = rentals.Single(r => r.Id == rental.Id);

            Assert.Equal(skateId, rental.SkateId);
            Assert.Equal("Eiskunstlauf", rental.Type);
            Assert.Equal("Damen", rental.Category);
            Assert.Equal("Weiß", rental.Color);
            Assert.Equal(38, rental.Size);
            Assert.Equal(original.ReturnCode, rental.ReturnCode);
            Assert.Equal(original.RentedAt, rental.RentedAt);
            Assert.Equal(DateTimeKind.Utc, rental.RentedAt.Kind);
        }
    }

    // Fehlgeschlagene Speicherung darf den Bestand nicht verändern
    [Fact]
    public async Task CreateAsync_ShouldRollbackOnSaveFailure()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 5);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        // Datenbankfehler beim Speichern einer neuen Ausleihe erzwingen
        await database.Context.Database.ExecuteSqlRawAsync(
            """
            CREATE TRIGGER RejectRentalInsert
            BEFORE INSERT ON Rentals
            BEGIN
                SELECT RAISE(ABORT, 'Testfehler beim Speichern');
            END;
            """);

        // Ausleihe muss aufgrund des Datenbankfehlers fehlschlagen
        await Assert.ThrowsAsync<DbUpdateException>(() =>
            service.CreateAsync(new CreateRentalDto
            {
                SkateId = skateId
            }));

        // Nicht gespeicherte Änderungen aus dem ChangeTracker entfernen
        database.Context.ChangeTracker.Clear();

        // Bestand und Ausleihen müssen unverändert bleiben
        await AssertRentalStateAsync(database, skateId, 5);
    }

    // Nicht abgeschlossene Transaktion vollständig zurückrollen
    [Fact]
    public async Task Transaction_ShouldRollbackWithoutCommit()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 5);

        var unitOfWork = new UnitOfWork(database.Context);

        // Ausleihe und Bestandsänderung innerhalb einer Transaktion speichern
        await using (var transaction =
            await unitOfWork.BeginTransactionAsync())
        {
            var skate = await database.Context.Skates
                .SingleAsync(s => s.Id == skateId);

            skate.AvailableQuantity--;

            database.Context.Rentals.Add(new Rental
            {
                SkateId = skateId,
                RentedAt = DateTime.UtcNow,
                ReturnCode = "ABCD-EFGH"
            });

            await unitOfWork.SaveChangesAsync();

            // Änderungen innerhalb der offenen Transaktion überprüfen
            await AssertRentalStateAsync(database, skateId, 4);

            // Transaktion bewusst ohne Commit verlassen
        }

        // Gespeicherten Zustand unabhängig vom ChangeTracker überprüfen
        database.Context.ChangeTracker.Clear();

        await AssertRentalStateAsync(database, skateId, 5);
    }

    // Doppelte Rückgabecodes durch den Datenbankindex verhindern
    [Fact]
    public async Task Database_ShouldRejectDuplicateReturnCode()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 4);

        // Bereits verwendeten Rückgabecode aus der Datenbank laden
        var existingRental = await database.Context.Rentals
            .AsNoTracking()
            .SingleAsync();

        // Weitere Ausleihe mit identischem Rückgabecode vormerken
        var skate = await database.Context.Skates
            .SingleAsync(s => s.Id == skateId);

        skate.AvailableQuantity--;

        database.Context.Rentals.Add(new Rental
        {
            SkateId = skateId,
            RentedAt = DateTime.UtcNow,
            ReturnCode = existingRental.ReturnCode
        });

        // Eindeutiger Datenbankindex muss die Speicherung verhindern
        await Assert.ThrowsAsync<DbUpdateException>(() =>
            database.Context.SaveChangesAsync());

        database.Context.ChangeTracker.Clear();

        // Ursprünglichen Bestand und vorhandene Ausleihe überprüfen
        await AssertRentalStateAsync(database, skateId, 4);

        var saved = await database.Context.Rentals
            .AsNoTracking()
            .SingleAsync();

        Assert.Equal(existingRental.Id, saved.Id);
        Assert.Equal(existingRental.ReturnCode, saved.ReturnCode);
    }

    // Ungültige Rückgabecodes durch den Check Constraint verhindern
    [Theory]
    [InlineData("ABCD1234")]
    [InlineData("ABCDE-1234")]
    [InlineData("abcd-1234")]
    [InlineData("ABCD-12!4")]
    public async Task Database_ShouldRejectInvalidReturnCode(
        string returnCode)
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 5);

        // Fachliche Codegenerierung bewusst umgehen
        database.Context.Rentals.Add(new Rental
        {
            SkateId = skateId,
            RentedAt = DateTime.UtcNow,
            ReturnCode = returnCode
        });

        var exception = await Assert.ThrowsAsync<DbUpdateException>(() =>
            database.Context.SaveChangesAsync());

        Assert.Contains(
            "CK_Rentals_ReturnCode",
            exception.InnerException?.Message ?? string.Empty);

        database.Context.ChangeTracker.Clear();

        // Ungültiger Rückgabecode darf nicht gespeichert sein
        Assert.Empty(await database.Context.Rentals.ToListAsync());

        await AssertRentalStateAsync(database, skateId, 5);
    }

    // Schlittschuh zurückgeben und aktuelle Rückgabeinformationen überprüfen
    [Fact]
    public async Task ReturnAsync_ShouldRestoreAvailability()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 3);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        // Einen von zwei aktiven Ausleihvorgängen auswählen
        var rental = await database.Context.Rentals
            .AsNoTracking()
            .FirstAsync(r => r.ReturnCode == "AAAA-AAA2");

        // Rückgabe mit Kleinbuchstaben durchführen
        var result = await service.ReturnAsync(new ReturnSkateDto
        {
            ReturnCode = rental.ReturnCode.ToLowerInvariant()
        });

        // Vollständige Rückgabeinformationen überprüfen
        Assert.NotNull(result);
        Assert.Equal(skateId, result.SkateId);
        Assert.Equal("Eiskunstlauf", result.Type);
        Assert.Equal("Damen", result.Category);
        Assert.Equal("Weiß", result.Color);
        Assert.Equal(38, result.Size);
        Assert.Equal("A1.1", result.StorageLocation);

        database.Context.ChangeTracker.Clear();

        // Verfügbarkeit erhöhen und reservierte Lagerkapazität erhalten
        await AssertRentalStateAsync(database, skateId, 4);

        // Ausschließlich die zurückgegebene Ausleihe entfernen
        var remainingRental = await database.Context.Rentals
            .AsNoTracking()
            .SingleAsync();

        Assert.Equal("AAAA-AAA3", remainingRental.ReturnCode);
    }

    // Bereits verwendeten Rückgabecode nicht erneut akzeptieren
    [Fact]
    public async Task ReturnAsync_ShouldRejectRepeatedReturn()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 4);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        var dto = new ReturnSkateDto
        {
            ReturnCode = "AAAA-AAA2"
        };

        // Erste Rückgabe erfolgreich durchführen
        var result = await service.ReturnAsync(dto);

        Assert.NotNull(result);

        // Erneute Rückgabe mit demselben Code ablehnen
        var repeatedResult = await service.ReturnAsync(dto);

        Assert.Null(repeatedResult);

        database.Context.ChangeTracker.Clear();

        // Bestand darf durch die zweite Rückgabe nicht verändert werden
        await AssertRentalStateAsync(database, skateId, 5);
    }

    // Rückgabe bei bereits vollständig verfügbarem Bestand verhindern
    [Fact]
    public async Task ReturnAsync_ShouldRejectInvalidStockState()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 5);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        // Inkonsistenten Datenbankzustand mit aktiver Ausleihe erzeugen
        database.Context.Rentals.Add(new Rental
        {
            SkateId = skateId,
            RentedAt = DateTime.UtcNow,
            ReturnCode = "AAAA-AAA2"
        });

        await database.Context.SaveChangesAsync();

        database.Context.ChangeTracker.Clear();

        // Rückgabe trotz bereits vollständig verfügbarem Bestand versuchen
        var exception = await Assert.ThrowsAsync<ConflictException>(() =>
            service.ReturnAsync(new ReturnSkateDto
            {
                ReturnCode = "AAAA-AAA2"
            }));

        Assert.Equal(
            "Die Rückgabe ist nicht möglich, da der Bestand bereits vollständig verfügbar ist.",
            exception.Message);

        database.Context.ChangeTracker.Clear();

        // Bestand und aktive Ausleihe müssen unverändert bleiben
        var skate = await database.Context.Skates
            .AsNoTracking()
            .SingleAsync(s => s.Id == skateId);

        Assert.Equal(5, skate.TotalQuantity);
        Assert.Equal(5, skate.AvailableQuantity);

        var rental = await database.Context.Rentals
            .AsNoTracking()
            .SingleAsync();

        Assert.Equal("AAAA-AAA2", rental.ReturnCode);
    }

    // Fehlgeschlagene Rückgabe vollständig zurückrollen
    [Fact]
    public async Task ReturnAsync_ShouldRollbackOnSaveFailure()
    {
        await using var database = await TestDatabase.CreateAsync();

        int skateId = await PrepareRentalTestAsync(database, 4);

        var service = TestServiceFactory.CreateRentalService(
            database.Context);

        // Datenbankfehler beim Entfernen einer Ausleihe erzwingen
        await database.Context.Database.ExecuteSqlRawAsync(
            """
            CREATE TRIGGER RejectRentalDelete
            BEFORE DELETE ON Rentals
            BEGIN
                SELECT RAISE(ABORT, 'Testfehler bei der Rückgabe');
            END;
            """);

        // Rückgabe muss aufgrund des Datenbankfehlers fehlschlagen
        await Assert.ThrowsAsync<DbUpdateException>(() =>
            service.ReturnAsync(new ReturnSkateDto
            {
                ReturnCode = "AAAA-AAA2"
            }));

        // Nicht gespeicherte Änderungen aus dem ChangeTracker entfernen
        database.Context.ChangeTracker.Clear();

        // Bestand und aktive Ausleihe müssen unverändert bleiben
        await AssertRentalStateAsync(database, skateId, 4);

        var rental = await database.Context.Rentals
            .AsNoTracking()
            .SingleAsync();

        Assert.Equal("AAAA-AAA2", rental.ReturnCode);
    }

    // Gemeinsame Testdaten für Ausleihvorgänge vorbereiten
    private static async Task<int> PrepareRentalTestAsync(
        TestDatabase database,
        int available)
    {
        var location = new StorageLocation
        {
            Code = "A1.1",
            MaxCapacity = 10
        };

        // Schlittschuhbestand mit fünf Paaren vorbereiten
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

        database.Context.Skates.Add(skate);

        // Bereits ausgeliehene Paare durch aktive Ausleihen abbilden
        for (int i = 0; i < 5 - available; i++)
        {
            database.Context.Rentals.Add(new Rental
            {
                Skate = skate,
                RentedAt = new DateTime(
                    2026, 1, 1, 10, 0, 0, DateTimeKind.Utc),
                ReturnCode = $"AAAA-AAA{i + 2}"
            });
        }

        await database.Context.SaveChangesAsync();

        // Erneutes Laden der Entitäten über das Repository erzwingen
        database.Context.ChangeTracker.Clear();

        return skate.Id;
    }

    // Gespeicherten Bestand, aktive Ausleihen und Lagerbelegung überprüfen
    private static async Task AssertRentalStateAsync(
        TestDatabase database,
        int skateId,
        int expectedAvailable)
    {
        var saved = await database.Context.Skates
            .AsNoTracking()
            .Include(s => s.StorageLocationEntity)
            .SingleAsync(s => s.Id == skateId);

        Assert.Equal(5, saved.TotalQuantity);
        Assert.Equal(expectedAvailable, saved.AvailableQuantity);
        Assert.Equal("A1.1", saved.StorageLocationEntity.Code);

        // Anzahl aktiver Ausleihen muss der ausgeliehenen Menge entsprechen
        Assert.Equal(
            5 - expectedAvailable,
            await database.Context.Rentals.CountAsync(
                r => r.SkateId == skateId));

        // Keine zusätzlichen Ausleihen für andere Bestände zulassen
        Assert.Equal(
            5 - expectedAvailable,
            await database.Context.Rentals.CountAsync());

        // Lagerkapazität bleibt auch bei ausgeliehenen Paaren reserviert
        Assert.Equal(
            5,
            await database.Context.Skates
                .Where(s => s.StorageLocationEntity.Code == "A1.1")
                .SumAsync(s => s.TotalQuantity));
    }
}