using System.Net;
using System.Net.Http.Json;
using System.Text;
using backend.Application.DTOs.Rentals;
using backend.Application.DTOs.Skates;
using Microsoft.AspNetCore.Mvc;
using backend.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Backend.Tests.IntegrationTests;

// Integrationstests für die Ausleihverwaltungs-API
public class RentalApiTests
{
    // API liefert zunächst eine leere Ausleihübersicht
    [Fact]
    public async Task GetAll_ShouldReturnEmptyList()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        // Act
        var response = await client.GetAsync("/api/rentals");

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var rentals = await response.Content
            .ReadFromJsonAsync<List<RentalResponseDto>>();

        Assert.NotNull(rentals);
        Assert.Empty(rentals);
    }

    // Schlittschuhe über die API ausleihen und gespeicherte Daten prüfen
    [Fact]
    public async Task Create_ShouldSaveAndReturnRental()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var skate = await CreateTestSkateAsync(client);

        var dto = new CreateRentalDto
        {
            SkateId = skate.Id
        };

        // Act
        var response = await client.PostAsJsonAsync(
            "/api/rentals", dto);

        // Assert
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var created = await response.Content
            .ReadFromJsonAsync<RentalResponseDto>();

        Assert.NotNull(created);
        Assert.True(created.Id > 0);
        Assert.Equal(skate.Id, created.SkateId);
        Assert.Equal(skate.Type, created.Type);
        Assert.Equal(skate.Category, created.Category);
        Assert.Equal(skate.Color, created.Color);
        Assert.Equal(skate.Size, created.Size);
        Assert.Equal(DateTimeKind.Utc, created.RentedAt.Kind);

        Assert.Matches(
            @"^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$",
            created.ReturnCode);

        // Gespeicherte Ausleihe erneut über die API abrufen
        var rentalsResponse = await client.GetAsync("/api/rentals");

        Assert.Equal(HttpStatusCode.OK, rentalsResponse.StatusCode);

        var rentals = await rentalsResponse.Content
            .ReadFromJsonAsync<List<RentalResponseDto>>();

        Assert.NotNull(rentals);

        var saved = Assert.Single(rentals);

        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(created.SkateId, saved.SkateId);
        Assert.Equal(created.ReturnCode, saved.ReturnCode);
        Assert.Equal(created.RentedAt, saved.RentedAt);
        Assert.Equal(DateTimeKind.Utc, saved.RentedAt.Kind);

        // Reduzierten verfügbaren Bestand über die API überprüfen
        await AssertSkateStateAsync(
            client, skate, skate.AvailableQuantity - 1);
    }

    // Weitere Ausleihe bei vollständig ausgeliehenem Bestand verhindern
    [Fact]
    public async Task Create_ShouldRejectUnavailableSkate()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var skate = await CreateTestSkateAsync(client, quantity: 1);

        var dto = new CreateRentalDto
        {
            SkateId = skate.Id
        };

        // Letztes verfügbares Paar ausleihen
        var firstResponse = await client.PostAsJsonAsync(
            "/api/rentals", dto);

        Assert.Equal(HttpStatusCode.Created, firstResponse.StatusCode);

        var firstRental = await firstResponse.Content
            .ReadFromJsonAsync<RentalResponseDto>();

        Assert.NotNull(firstRental);

        // Act
        var response = await client.PostAsJsonAsync(
            "/api/rentals", dto);

        // Assert
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(409, problem.Status);
        Assert.Equal("Konflikt bei der Verarbeitung", problem.Title);
        Assert.Equal(
            "Schlittschuhe aktuell nicht verfügbar.",
            problem.Detail);

        // Ursprüngliche Ausleihe muss unverändert erhalten bleiben
        var rentalsResponse = await client.GetAsync("/api/rentals");

        Assert.Equal(HttpStatusCode.OK, rentalsResponse.StatusCode);

        var rentals = await rentalsResponse.Content
            .ReadFromJsonAsync<List<RentalResponseDto>>();

        Assert.NotNull(rentals);

        var saved = Assert.Single(rentals);

        Assert.Equal(firstRental.Id, saved.Id);
        Assert.Equal(firstRental.SkateId, saved.SkateId);
        Assert.Equal(firstRental.ReturnCode, saved.ReturnCode);
        Assert.Equal(firstRental.RentedAt, saved.RentedAt);

        // Bestand darf nicht unter null reduziert werden
        await AssertSkateStateAsync(client, skate, 0);
    }

    // Ausleihe mit nicht existierender Schlittschuh-ID ablehnen
    [Fact]
    public async Task Create_ShouldRejectUnknownSkate()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var skate = await CreateTestSkateAsync(client);

        var dto = new CreateRentalDto
        {
            SkateId = 99999
        };

        // Act
        var response = await client.PostAsJsonAsync(
            "/api/rentals", dto);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(400, problem.Status);
        Assert.Equal("Ungültige Eingabedaten", problem.Title);
        Assert.Equal(
            "Schlittschuhe existieren nicht.",
            problem.Detail);

        // Vorhandenen Bestand und leere Ausleihübersicht überprüfen
        await AssertSkateStateAsync(
            client, skate, skate.AvailableQuantity);

        await AssertNoRentalsAsync(client);
    }

    // Ungültige oder fehlende Bestands-ID mittels DTO-Validierung ablehnen
    [Theory]
    [InlineData("{\"skateId\":0}")]
    [InlineData("{\"skateId\":-1}")]
    [InlineData("{}")]
    public async Task Create_ShouldRejectInvalidDto(string json)
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var skate = await CreateTestSkateAsync(client);

        using var content = new StringContent(
            json,
            Encoding.UTF8,
            "application/json");

        // Act
        var response = await client.PostAsync(
            "/api/rentals", content);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ValidationProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(400, problem.Status);
        Assert.Contains("SkateId", problem.Errors.Keys);

        // Ungültige Anfragen dürfen keine Daten verändern
        await AssertSkateStateAsync(
            client, skate, skate.AvailableQuantity);

        await AssertNoRentalsAsync(client);
    }

    // Gleichzeitige Ausleihe des letzten verfügbaren Paars absichern
    [Fact]
    public async Task Create_ShouldAllowOnlyOneConcurrentRental()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();

        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var skate = await CreateTestSkateAsync(
            client1, quantity: 1);

        // Beide Anfragen über ein gemeinsames Startsignal freigeben
        var startSignal = new TaskCompletionSource<bool>(
            TaskCreationOptions.RunContinuationsAsynchronously);

        // Zwei unabhängige Ausleihanfragen vorbereiten
        var firstRequest = Task.Run(async () =>
        {
            await startSignal.Task;

            return await client1.PostAsJsonAsync(
                "/api/rentals",
                new CreateRentalDto
                {
                    SkateId = skate.Id
                });
        });

        var secondRequest = Task.Run(async () =>
        {
            await startSignal.Task;

            return await client2.PostAsJsonAsync(
                "/api/rentals",
                new CreateRentalDto
                {
                    SkateId = skate.Id
                });
        });

        // Act
        startSignal.SetResult(true);

        var responses = await Task.WhenAll(
            firstRequest, secondRequest);

        // Assert
        // Genau eine Anfrage muss erfolgreich sein
        var successfulResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Created);

        // Genau eine Anfrage muss wegen fehlender Verfügbarkeit scheitern
        var rejectedResponse = Assert.Single(
            responses,
            r => r.StatusCode == HttpStatusCode.Conflict);

        var created = await successfulResponse.Content
            .ReadFromJsonAsync<RentalResponseDto>();

        Assert.NotNull(created);

        var problem = await rejectedResponse.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(409, problem.Status);
        Assert.Equal("Konflikt bei der Verarbeitung", problem.Title);
        Assert.Equal(
            "Schlittschuhe aktuell nicht verfügbar.",
            problem.Detail);

        // Verfügbarer Bestand darf nicht unter null fallen
        await AssertSkateStateAsync(client1, skate, 0);

        // Genau eine aktive Ausleihe darf gespeichert sein
        var rentalsResponse = await client1.GetAsync("/api/rentals");

        Assert.Equal(HttpStatusCode.OK, rentalsResponse.StatusCode);

        var rentals = await rentalsResponse.Content
            .ReadFromJsonAsync<List<RentalResponseDto>>();

        Assert.NotNull(rentals);

        var saved = Assert.Single(rentals);

        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(skate.Id, saved.SkateId);
        Assert.Equal(created.ReturnCode, saved.ReturnCode);
    }

    // Erfolgreiche Rückgabe und anschließende doppelte Rückgabe überprüfen
    [Fact]
    public async Task Return_ShouldRestoreAvailabilityAndRejectRepeatedReturn()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var skate = await CreateTestSkateAsync(client);

        var rentalResponse = await client.PostAsJsonAsync(
            "/api/rentals",
            new CreateRentalDto
            {
                SkateId = skate.Id
            });

        Assert.Equal(HttpStatusCode.Created, rentalResponse.StatusCode);

        var rental = await rentalResponse.Content
            .ReadFromJsonAsync<RentalResponseDto>();

        Assert.NotNull(rental);

        var dto = new ReturnSkateDto
        {
            ReturnCode = rental.ReturnCode.ToLowerInvariant()
        };

        // Act
        var response = await client.PostAsJsonAsync(
            "/api/rentals/return", dto);

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var returned = await response.Content
            .ReadFromJsonAsync<ReturnResponseDto>();

        Assert.NotNull(returned);
        Assert.Equal(skate.Id, returned.SkateId);
        Assert.Equal(skate.Type, returned.Type);
        Assert.Equal(skate.Category, returned.Category);
        Assert.Equal(skate.Color, returned.Color);
        Assert.Equal(skate.Size, returned.Size);
        Assert.Equal(skate.StorageLocation, returned.StorageLocation);

        // Wiederhergestellte Verfügbarkeit und entfernte Ausleihe überprüfen
        await AssertSkateStateAsync(
            client, skate, skate.AvailableQuantity);

        await AssertNoRentalsAsync(client);

        // Erneute Rückgabe mit demselben Code ablehnen
        var repeatedResponse = await client.PostAsJsonAsync(
            "/api/rentals/return", dto);

        Assert.Equal(HttpStatusCode.NotFound, repeatedResponse.StatusCode);

        var problem = await repeatedResponse.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(404, problem.Status);
        Assert.Equal("Ausleihe nicht gefunden", problem.Title);
        Assert.Equal(
            "Kein aktiver Ausleihvorgang mit diesem Rückgabecode gefunden.",
            problem.Detail);

        // Keine zusätzliche Bestandsänderung durch doppelte Rückgabe
        await AssertSkateStateAsync(
            client, skate, skate.AvailableQuantity);

        await AssertNoRentalsAsync(client);
    }

    // Ungültiges Rückgabecodeformat mittels DTO-Validierung ablehnen
    [Fact]
    public async Task Return_ShouldRejectInvalidDto()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var skate = await CreateTestSkateAsync(client);

        var dto = new ReturnSkateDto
        {
            ReturnCode = "ABC"
        };

        // Act
        var response = await client.PostAsJsonAsync(
            "/api/rentals/return", dto);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ValidationProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(400, problem.Status);
        Assert.Contains("ReturnCode", problem.Errors.Keys);

        // Ungültige Rückgabe darf keine Daten verändern
        await AssertSkateStateAsync(
            client, skate, skate.AvailableQuantity);

        await AssertNoRentalsAsync(client);
    }

    // Ungültigen Bestandszustand als Rückgabekonflikt melden
    [Fact]
    public async Task Return_ShouldRejectInvalidStockState()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var skate = await CreateTestSkateAsync(client);

        var rentalResponse = await client.PostAsJsonAsync(
            "/api/rentals",
            new CreateRentalDto
            {
                SkateId = skate.Id
            });

        Assert.Equal(HttpStatusCode.Created, rentalResponse.StatusCode);

        var rental = await rentalResponse.Content
            .ReadFromJsonAsync<RentalResponseDto>();

        Assert.NotNull(rental);

        // Inkonsistenten Bestandszustand in der Testdatenbank erzeugen
        using (var scope = factory.Services.CreateScope())
        {
            var database = scope.ServiceProvider
                .GetRequiredService<SkateDbContext>();

            var storedSkate = await database.Skates.FindAsync(skate.Id);

            Assert.NotNull(storedSkate);

            storedSkate.AvailableQuantity = storedSkate.TotalQuantity;

            await database.SaveChangesAsync();
        }

        // Act
        var response = await client.PostAsJsonAsync(
            "/api/rentals/return",
            new ReturnSkateDto
            {
                ReturnCode = rental.ReturnCode
            });

        // Assert
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(409, problem.Status);
        Assert.Equal("Konflikt bei der Verarbeitung", problem.Title);
        Assert.Equal(
            "Die Rückgabe ist nicht möglich, da der Bestand bereits vollständig verfügbar ist.",
            problem.Detail);

        // Bestand darf den Gesamtbestand nicht überschreiten
        await AssertSkateStateAsync(
            client, skate, skate.TotalQuantity);

        // Aktive Ausleihe muss trotz fehlgeschlagener Rückgabe erhalten bleiben
        var rentalsResponse = await client.GetAsync("/api/rentals");

        Assert.Equal(HttpStatusCode.OK, rentalsResponse.StatusCode);

        var rentals = await rentalsResponse.Content
            .ReadFromJsonAsync<List<RentalResponseDto>>();

        Assert.NotNull(rentals);

        var saved = Assert.Single(rentals);

        Assert.Equal(rental.Id, saved.Id);
        Assert.Equal(rental.ReturnCode, saved.ReturnCode);
    }

    // Schlittschuhbestand für Ausleihtests über die API erstellen
    private static async Task<SkateResponseDto> CreateTestSkateAsync(
        HttpClient client,
        int quantity = 4)
    {
        var dto = new CreateSkateDto
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            Quantity = quantity,
            StorageLocation = "A1.1"
        };

        var response = await client.PostAsJsonAsync(
            "/api/skates", dto);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var created = await response.Content
            .ReadFromJsonAsync<SkateResponseDto>();

        Assert.NotNull(created);

        return created;
    }

    // Gespeicherte Bestandsdaten erneut über die API überprüfen
    private static async Task AssertSkateStateAsync(
        HttpClient client,
        SkateResponseDto original,
        int expectedAvailable)
    {
        var response = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var skates = await response.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);

        var saved = Assert.Single(skates);

        Assert.Equal(original.Id, saved.Id);
        Assert.Equal(original.Type, saved.Type);
        Assert.Equal(original.Category, saved.Category);
        Assert.Equal(original.Color, saved.Color);
        Assert.Equal(original.Size, saved.Size);
        Assert.Equal(original.StorageLocation, saved.StorageLocation);
        Assert.Equal(original.TotalQuantity, saved.TotalQuantity);
        Assert.Equal(expectedAvailable, saved.AvailableQuantity);
    }

    // Sicherstellen, dass keine Ausleihen gespeichert wurden
    private static async Task AssertNoRentalsAsync(HttpClient client)
    {
        var response = await client.GetAsync("/api/rentals");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var rentals = await response.Content
            .ReadFromJsonAsync<List<RentalResponseDto>>();

        Assert.NotNull(rentals);
        Assert.Empty(rentals);
    }
}