using System.Net;
using System.Net.Http.Json;
using backend.Application.DTOs.Rentals;
using backend.Application.DTOs.Skates;
using backend.Application.DTOs.Storage;
using Microsoft.AspNetCore.Mvc;
using backend.Infrastructure.Persistence;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using backend.Application.Interfaces;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace Backend.Tests.IntegrationTests;

// Integrationstests für konkurrierende API-Anfragen mit SQLite
public class ConcurrencyApiTests
{
    // Gleichzeitige Ausleihe des letzten verfügbaren Paars absichern
    [Fact]
    public async Task Create_ShouldAllowOnlyOneConcurrentRental()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var skate = await CreateTestSkateAsync(
            client1, 38, 1, "A1.1");

        var dto = new CreateRentalDto
        {
            SkateId = skate.Id
        };

        // Act
        var responses = await ExecuteConcurrentlyAsync(
            () => client1.PostAsJsonAsync("/api/rentals", dto),
            () => client2.PostAsJsonAsync("/api/rentals", dto));

        // Assert
        var successfulResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Created);

        var rejectedResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Conflict);

        var created = await successfulResponse.Content
            .ReadFromJsonAsync<RentalResponseDto>();

        Assert.NotNull(created);

        await AssertConflictAsync(
            rejectedResponse,
            "Schlittschuhe aktuell nicht verfügbar.");

        // Gespeicherten Bestand und aktive Ausleihe überprüfen
        var saved = Assert.Single(await GetSkatesAsync(client1));

        Assert.Equal(skate.Id, saved.Id);
        Assert.Equal(1, saved.TotalQuantity);
        Assert.Equal(0, saved.AvailableQuantity);

        var rental = Assert.Single(await GetRentalsAsync(client1));

        Assert.Equal(created.Id, rental.Id);
        Assert.Equal(skate.Id, rental.SkateId);
        Assert.Equal(created.ReturnCode, rental.ReturnCode);

        await AssertStorageAsync(client1, "A1.1", 1);
    }

    // Gleichzeitige Rückgabe desselben Rückgabecodes verhindern
    [Fact]
    public async Task Return_ShouldAllowOnlyOneConcurrentReturn()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var skate = await CreateTestSkateAsync(
            client1, 38, 1, "A1.1");

        var rental = await CreateTestRentalAsync(
            client1, skate.Id);

        var dto = new ReturnSkateDto
        {
            ReturnCode = rental.ReturnCode
        };

        // Act
        var responses = await ExecuteConcurrentlyAsync(
            () => client1.PostAsJsonAsync("/api/rentals/return", dto),
            () => client2.PostAsJsonAsync("/api/rentals/return", dto));

        // Assert
        var successfulResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.OK);

        var rejectedResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.NotFound);

        var returned = await successfulResponse.Content
            .ReadFromJsonAsync<ReturnResponseDto>();

        Assert.NotNull(returned);
        Assert.Equal(skate.Id, returned.SkateId);
        Assert.Equal("A1.1", returned.StorageLocation);

        var problem = await rejectedResponse.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(404, problem.Status);
        Assert.Equal("Ausleihe nicht gefunden", problem.Title);

        // Verfügbarkeit darf nur einmal erhöht werden
        var saved = Assert.Single(await GetSkatesAsync(client1));

        Assert.Equal(skate.Id, saved.Id);
        Assert.Equal(1, saved.TotalQuantity);
        Assert.Equal(1, saved.AvailableQuantity);

        Assert.Empty(await GetRentalsAsync(client1));

        await AssertStorageAsync(client1, "A1.1", 1);
    }

    // Gleichzeitige Neuanlage identischer Bestandspositionen verhindern
    [Fact]
    public async Task Create_ShouldRejectConcurrentDuplicate()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var dto = CreateSkateData(38, 2, "A1.1");

        // Act
        var responses = await ExecuteConcurrentlyAsync(
            () => client1.PostAsJsonAsync("/api/skates", dto),
            () => client2.PostAsJsonAsync("/api/skates", dto));

        // Assert
        var successfulResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Created);

        var rejectedResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Conflict);

        var created = await successfulResponse.Content
            .ReadFromJsonAsync<SkateResponseDto>();

        Assert.NotNull(created);

        await AssertConflictAsync(
            rejectedResponse,
            "Schlittschuhe existieren bereits im Regalfach.");

        // Genau eine Bestandsposition darf gespeichert sein
        var saved = Assert.Single(await GetSkatesAsync(client1));

        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(2, saved.TotalQuantity);
        Assert.Equal(2, saved.AvailableQuantity);

        await AssertStorageAsync(client1, "A1.1", 2);
    }

    // Überbelegung durch gleichzeitig angelegte Bestände verhindern
    [Fact]
    public async Task Create_ShouldNotExceedCapacityConcurrently()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var initial = await CreateTestSkateAsync(
            client1, 38, 6, "A1.1");

        var dto1 = CreateSkateData(39, 3, "A1.1");
        var dto2 = CreateSkateData(40, 3, "A1.1");

        // Act
        var responses = await ExecuteConcurrentlyAsync(
            () => client1.PostAsJsonAsync("/api/skates", dto1),
            () => client2.PostAsJsonAsync("/api/skates", dto2));

        // Assert
        Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Created);

        var rejectedResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Conflict);

        await AssertConflictAsync(
            rejectedResponse,
            "Das Regalfach hat nicht genügend freie Slots.");

        // Ursprünglichen Bestand und genau eine Neuanlage überprüfen
        var skates = await GetSkatesAsync(client1);

        Assert.Equal(2, skates.Count);

        var savedInitial = Assert.Single(
            skates, s => s.Id == initial.Id);

        var added = Assert.Single(
            skates, s => s.Id != initial.Id);

        Assert.Equal(6, savedInitial.TotalQuantity);
        Assert.Equal(6, savedInitial.AvailableQuantity);

        Assert.Equal(3, added.TotalQuantity);
        Assert.Equal(3, added.AvailableQuantity);

        Assert.Equal(9, skates.Sum(s => s.TotalQuantity));
        Assert.Equal(9, skates.Sum(s => s.AvailableQuantity));

        await AssertStorageAsync(client1, "A1.1", 9);
    }

    // Konkurrierende Mengenänderungen bei begrenztem Bestand absichern
    [Theory]
    [InlineData(6, 3, "increase", 9)]
    [InlineData(5, 3, "decrease", 2)]
    public async Task UpdateQuantity_ShouldRejectConcurrentConflict(
        int initialQuantity,
        int amount,
        string action,
        int expectedQuantity)
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var skate = await CreateTestSkateAsync(
            client1, 38, initialQuantity, "A1.1");

        var dto = new UpdateSkateQuantityDto
        {
            Amount = amount,
            Action = action
        };

        string path = $"/api/skates/{skate.Id}/quantity";

        // Act
        var responses = await ExecuteConcurrentlyAsync(
            () => client1.PatchAsJsonAsync(path, dto),
            () => client2.PatchAsJsonAsync(path, dto));

        // Assert
        var successfulResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.OK);

        var rejectedResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Conflict);

        string expectedDetail = action == "increase"
            ? "Das Regalfach hat nicht genügend freie Slots."
            : "Die Menge kann nicht reduziert werden. " +
              "Mindestens ein Paar muss im Gesamtbestand bleiben " +
              "und die Reduktionsmenge darf den verfügbaren " +
              "Bestand nicht überschreiten.";

        await AssertConflictAsync(
            rejectedResponse, expectedDetail);

        var updated = await successfulResponse.Content
            .ReadFromJsonAsync<SkateResponseDto>();

        Assert.NotNull(updated);
        Assert.Equal(expectedQuantity, updated.TotalQuantity);
        Assert.Equal(expectedQuantity, updated.AvailableQuantity);

        // Tatsächlich gespeicherten Bestand überprüfen
        var saved = Assert.Single(await GetSkatesAsync(client1));

        Assert.Equal(skate.Id, saved.Id);
        Assert.Equal(expectedQuantity, saved.TotalQuantity);
        Assert.Equal(expectedQuantity, saved.AvailableQuantity);

        await AssertStorageAsync(
            client1, "A1.1", expectedQuantity);
    }

    // Gleichzeitige Verschiebungen in ein begrenztes Zielregalfach absichern
    [Fact]
    public async Task UpdateStorage_ShouldNotExceedCapacityConcurrently()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var skate1 = await CreateTestSkateAsync(
            client1, 38, 3, "A1.1");

        var skate2 = await CreateTestSkateAsync(
            client1, 39, 3, "A1.2");

        var target = await CreateTestSkateAsync(
            client1, 40, 6, "A1.3");

        var dto = new UpdateSkateStorageDto
        {
            StorageLocation = "A1.3"
        };

        // Act
        var responses = await ExecuteConcurrentlyAsync(
            () => client1.PatchAsJsonAsync(
                $"/api/skates/{skate1.Id}/storage", dto),
            () => client2.PatchAsJsonAsync(
                $"/api/skates/{skate2.Id}/storage", dto));

        // Assert
        Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.OK);

        var rejectedResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Conflict);

        await AssertConflictAsync(
            rejectedResponse,
            "Das Regalfach hat nicht genügend freie Slots.");

        var skates = await GetSkatesAsync(client1);

        Assert.Equal(3, skates.Count);

        var saved1 = Assert.Single(
            skates, s => s.Id == skate1.Id);

        var saved2 = Assert.Single(
            skates, s => s.Id == skate2.Id);

        var savedTarget = Assert.Single(
            skates, s => s.Id == target.Id);

        // Genau einer der beiden Bestände muss verschoben worden sein
        Assert.Single(
            new[] { saved1, saved2 },
            s => s.StorageLocation == "A1.3");

        Assert.Contains(
            saved1.StorageLocation,
            new[] { "A1.1", "A1.3" });

        Assert.Contains(
            saved2.StorageLocation,
            new[] { "A1.2", "A1.3" });

        Assert.Equal("A1.3", savedTarget.StorageLocation);

        // Lagerortwechsel dürfen die Bestandsmengen nicht verändern
        Assert.Equal(3, saved1.TotalQuantity);
        Assert.Equal(3, saved1.AvailableQuantity);

        Assert.Equal(3, saved2.TotalQuantity);
        Assert.Equal(3, saved2.AvailableQuantity);

        Assert.Equal(6, savedTarget.TotalQuantity);
        Assert.Equal(6, savedTarget.AvailableQuantity);

        Assert.Equal(12, skates.Sum(s => s.TotalQuantity));

        // Belegung der Quell- und Zielregalfächer überprüfen
        await AssertStorageAsync(
            client1,
            "A1.1",
            saved1.StorageLocation == "A1.1" ? 3 : 0);

        await AssertStorageAsync(
            client1,
            "A1.2",
            saved2.StorageLocation == "A1.2" ? 3 : 0);

        await AssertStorageAsync(client1, "A1.3", 9);
    }

    // Gleichzeitige Ausleihe und Bestandslöschung kontrolliert behandeln
    [Fact]
    public async Task RentalAndDeletion_ShouldPreserveDataIntegrity()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var skate = await CreateTestSkateAsync(
            client1, 38, 1, "A1.1");

        var dto = new CreateRentalDto
        {
            SkateId = skate.Id
        };

        // Act
        var responses = await ExecuteConcurrentlyAsync(
            () => client1.PostAsJsonAsync("/api/rentals", dto),
            () => client2.DeleteAsync($"/api/skates/{skate.Id}"));

        // Assert
        var rentalResponse = responses[0];
        var deleteResponse = responses[1];

        var skates = await GetSkatesAsync(client1);
        var rentals = await GetRentalsAsync(client1);

        if (rentalResponse.StatusCode == HttpStatusCode.Created)
        {
            // Erfolgreiche Ausleihe muss die Löschung verhindern
            Assert.Equal(
                HttpStatusCode.Conflict,
                deleteResponse.StatusCode);

            await AssertConflictAsync(
                deleteResponse,
                "Schlittschuhe können nur gelöscht werden, " +
                "wenn alle Paare verfügbar sind.");

            var saved = Assert.Single(skates);

            Assert.Equal(skate.Id, saved.Id);
            Assert.Equal(1, saved.TotalQuantity);
            Assert.Equal(0, saved.AvailableQuantity);

            var rental = Assert.Single(rentals);

            Assert.Equal(skate.Id, rental.SkateId);

            await AssertStorageAsync(client1, "A1.1", 1);
        }
        else
        {
            // Erfolgreiche Löschung muss eine nachfolgende Ausleihe verhindern
            Assert.Equal(
                HttpStatusCode.NoContent,
                deleteResponse.StatusCode);

            Assert.Equal(
                HttpStatusCode.BadRequest,
                rentalResponse.StatusCode);

            var problem = await rentalResponse.Content
                .ReadFromJsonAsync<ProblemDetails>();

            Assert.NotNull(problem);
            Assert.Equal(400, problem.Status);
            Assert.Equal(
                "Schlittschuhe existieren nicht.",
                problem.Detail);

            Assert.Empty(skates);
            Assert.Empty(rentals);

            await AssertStorageAsync(client1, "A1.1", 0);
        }
    }

    // Zwei zulässige Bestandserhöhungen ohne verlorene Änderung speichern
    [Fact]
    public async Task UpdateQuantity_ShouldPreserveBothValidConcurrentUpdates()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var skate = await CreateTestSkateAsync(
            client1, 38, 2, "A1.1");

        var dto = new UpdateSkateQuantityDto
        {
            Amount = 2,
            Action = "increase"
        };

        string path = $"/api/skates/{skate.Id}/quantity";

        // Act
        var responses = await ExecuteConcurrentlyAsync(
            () => client1.PatchAsJsonAsync(path, dto),
            () => client2.PatchAsJsonAsync(path, dto));

        // Assert
        Assert.All(responses, response =>
            Assert.Equal(
                HttpStatusCode.OK,
                response.StatusCode));

        // Beide Erhöhungen müssen im Endbestand enthalten sein
        var saved = Assert.Single(await GetSkatesAsync(client1));

        Assert.Equal(skate.Id, saved.Id);
        Assert.Equal(6, saved.TotalQuantity);
        Assert.Equal(6, saved.AvailableQuantity);

        await AssertStorageAsync(client1, "A1.1", 6);
    }

    // Gleichzeitige Ausleihe zweier verfügbarer Paare ermöglichen
    [Fact]
    public async Task Create_ShouldAllowBothValidConcurrentRentals()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var skate = await CreateTestSkateAsync(
            client1, 38, 2, "A1.1");

        var dto = new CreateRentalDto
        {
            SkateId = skate.Id
        };

        // Act
        var responses = await ExecuteConcurrentlyAsync(
            () => client1.PostAsJsonAsync("/api/rentals", dto),
            () => client2.PostAsJsonAsync("/api/rentals", dto));

        // Assert
        Assert.All(responses, response =>
            Assert.Equal(
                HttpStatusCode.Created,
                response.StatusCode));

        var rentals = await GetRentalsAsync(client1);

        Assert.Equal(2, rentals.Count);
        Assert.NotEqual(rentals[0].Id, rentals[1].Id);

        // Jede aktive Ausleihe benötigt einen eigenen Rückgabecode
        Assert.NotEqual(
            rentals[0].ReturnCode,
            rentals[1].ReturnCode);

        Assert.All(rentals, rental =>
            Assert.Equal(skate.Id, rental.SkateId));

        // Beide verfügbaren Paare müssen ausgeliehen sein
        var saved = Assert.Single(await GetSkatesAsync(client1));

        Assert.Equal(skate.Id, saved.Id);
        Assert.Equal(2, saved.TotalQuantity);
        Assert.Equal(0, saved.AvailableQuantity);

        await AssertStorageAsync(client1, "A1.1", 2);
    }

    // Tatsächlichen SQLite-Sperrkonflikt behandeln und erneuten Schreibzugriff ermöglichen
    [Fact]
    public async Task UpdateQuantity_ShouldRecoverAfterDatabaseLock()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();

        // Kurzes Datenbank-Timeout ausschließlich für diese Testanwendung konfigurieren
        using var testFactory = factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<IUnitOfWork>();

                services.AddScoped<IUnitOfWork>(provider =>
                {
                    var db = provider.GetRequiredService<SkateDbContext>();

                    db.Database.SetCommandTimeout(1);

                    var connection =
                        (SqliteConnection)db.Database.GetDbConnection();

                    connection.DefaultTimeout = 1;

                    return new UnitOfWork(db);
                });
            });
        });

        using var client = testFactory.CreateClient();

        var skate = await CreateTestSkateAsync(
            client, 38, 4, "A1.1");

        var dto = new UpdateSkateQuantityDto
        {
            Amount = 2,
            Action = "increase"
        };

        string path = $"/api/skates/{skate.Id}/quantity";

        // Verbindungsdaten der isolierten Testdatenbank ermitteln
        using var scope = testFactory.Services.CreateScope();

        var db = scope.ServiceProvider
            .GetRequiredService<SkateDbContext>();

        string connectionString =
            db.Database.GetDbConnection().ConnectionString;

        // Unabhängige SQLite-Verbindung für die Datenbanksperre öffnen
        await using var lockConnection =
            new SqliteConnection(connectionString);

        await lockConnection.OpenAsync();

        // Schreibtransaktion starten und während der API-Anfrage offen halten
        await using (var transaction =
            lockConnection.BeginTransaction(deferred: false))
        {
            // Act
            using var response = await client.PatchAsJsonAsync(
                path, dto);

            // Assert
            // Tatsächlichen Sperrkonflikt als standardisierte Fehlerantwort prüfen
            await AssertConflictAsync(
                response,
                "Die Datenbank wird gerade durch einen anderen Vorgang " +
                "verwendet oder die Daten wurden zwischenzeitlich geändert. " +
                "Bitte aktualisiere die Anzeige und versuche es erneut.");

            // Datenbanksperre durch Rollback freigeben
            await transaction.RollbackAsync();
        }

        // Sicherstellen, dass die abgelehnte Anfrage keine Daten verändert hat
        var unchanged = Assert.Single(await GetSkatesAsync(client));

        Assert.Equal(skate.Id, unchanged.Id);
        Assert.Equal(4, unchanged.TotalQuantity);
        Assert.Equal(4, unchanged.AvailableQuantity);

        await AssertStorageAsync(client, "A1.1", 4);

        // Dieselbe Bestandsänderung nach Freigabe der Datenbank erneut ausführen
        using var retryResponse = await client.PatchAsJsonAsync(
            path, dto);

        Assert.Equal(HttpStatusCode.OK, retryResponse.StatusCode);

        // Erfolgreiche Speicherung nach dem Sperrkonflikt überprüfen
        var updated = Assert.Single(await GetSkatesAsync(client));

        Assert.Equal(skate.Id, updated.Id);
        Assert.Equal(6, updated.TotalQuantity);
        Assert.Equal(6, updated.AvailableQuantity);

        Assert.Empty(await GetRentalsAsync(client));

        await AssertStorageAsync(client, "A1.1", 6);
    }

    // Zwei unabhängige HTTP-Anfragen über ein gemeinsames Startsignal freigeben
    private static async Task<HttpResponseMessage[]> ExecuteConcurrentlyAsync(
        Func<Task<HttpResponseMessage>> firstRequest,
        Func<Task<HttpResponseMessage>> secondRequest)
    {
        var startSignal = new TaskCompletionSource<bool>(
            TaskCreationOptions.RunContinuationsAsynchronously);

        async Task<HttpResponseMessage> ExecuteAsync(
            Func<Task<HttpResponseMessage>> request)
        {
            await startSignal.Task;

            return await request();
        }

        // Beide Anfragen vor der gemeinsamen Freigabe vorbereiten
        var first = ExecuteAsync(firstRequest);
        var second = ExecuteAsync(secondRequest);

        startSignal.SetResult(true);

        return await Task.WhenAll(first, second);
    }

    // Gültige Schlittschuhdaten für die Testbestände erstellen
    private static CreateSkateDto CreateSkateData(
        int size,
        int quantity,
        string storageLocation)
    {
        return new CreateSkateDto
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = size,
            Quantity = quantity,
            StorageLocation = storageLocation
        };
    }

    // Testbestand über die reguläre API anlegen
    private static async Task<SkateResponseDto> CreateTestSkateAsync(
        HttpClient client,
        int size,
        int quantity,
        string storageLocation)
    {
        using var response = await client.PostAsJsonAsync(
            "/api/skates",
            CreateSkateData(size, quantity, storageLocation));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var created = await response.Content
            .ReadFromJsonAsync<SkateResponseDto>();

        Assert.NotNull(created);

        return created;
    }

    // Aktive Ausleihe für einen Testbestand erstellen
    private static async Task<RentalResponseDto> CreateTestRentalAsync(
        HttpClient client,
        int skateId)
    {
        using var response = await client.PostAsJsonAsync(
            "/api/rentals",
            new CreateRentalDto
            {
                SkateId = skateId
            });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var rental = await response.Content
            .ReadFromJsonAsync<RentalResponseDto>();

        Assert.NotNull(rental);

        return rental;
    }

    // Tatsächlich gespeicherte Bestände über die API laden
    private static async Task<List<SkateResponseDto>> GetSkatesAsync(
        HttpClient client)
    {
        using var response = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var skates = await response.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);

        return skates;
    }

    // Tatsächlich gespeicherte aktive Ausleihen über die API laden
    private static async Task<List<RentalResponseDto>> GetRentalsAsync(
        HttpClient client)
    {
        using var response = await client.GetAsync("/api/rentals");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var rentals = await response.Content
            .ReadFromJsonAsync<List<RentalResponseDto>>();

        Assert.NotNull(rentals);

        return rentals;
    }

    // Belegte und freie Regalfachkapazität überprüfen
    private static async Task AssertStorageAsync(
        HttpClient client,
        string code,
        int expectedOccupied)
    {
        using var response = await client.GetAsync("/api/storage");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var locations = await response.Content
            .ReadFromJsonAsync<List<StorageLocationResponseDto>>();

        Assert.NotNull(locations);

        var location = Assert.Single(
            locations, l => l.Code == code);

        Assert.Equal(10, location.MaxCapacity);
        Assert.Equal(expectedOccupied, location.OccupiedPairs);

        Assert.Equal(
            10 - expectedOccupied,
            location.FreeCapacity);
    }

    // Standardisierte fachliche Konfliktantwort überprüfen
    private static async Task AssertConflictAsync(
        HttpResponseMessage response,
        string expectedDetail)
    {
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        Assert.Equal(
            "application/problem+json",
            response.Content.Headers.ContentType?.MediaType);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(409, problem.Status);
        Assert.Equal("Konflikt bei der Verarbeitung", problem.Title);
        Assert.Equal(expectedDetail, problem.Detail);
        Assert.True(problem.Extensions.ContainsKey("traceId"));
    }
}