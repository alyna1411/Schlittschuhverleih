using System.Net;
using System.Net.Http.Json;
using backend.Application.DTOs.Skates;
using Microsoft.AspNetCore.Mvc;
using backend.Application.DTOs.Rentals;
using backend.Application.DTOs.Storage;
using Xunit;

namespace Backend.Tests.IntegrationTests;

// Integrationstests für die Schlittschuhverwaltungs-API
public class SkateApiTests
{
    // API liefert einen zunächst leeren Schlittschuhbestand
    [Fact]
    public async Task GetAll_ShouldReturnEmptyList()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        // Act
        var response = await client.GetAsync("/api/skates");

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var skates = await response.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);
        Assert.Empty(skates);
    }

    // API-Anfrage mit zulässigem Host akzeptieren
    [Fact]
    public async Task GetAll_ShouldAcceptAllowedHost()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        client.DefaultRequestHeaders.Host = "localhost";

        // Act
        var response = await client.GetAsync("/api/skates");

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    // API-Anfrage mit unzulässigem Host ablehnen
    [Fact]
    public async Task GetAll_ShouldRejectDisallowedHost()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        client.DefaultRequestHeaders.Host = "invalid.example.com";

        // Act
        var response = await client.GetAsync("/api/skates");

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // Neuen Bestand über die API erstellen und anschließend abrufen
    [Fact]
    public async Task Create_ShouldSaveAndReturnSkate()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var dto = CreateValidDto();

        // Act
        var response = await client.PostAsJsonAsync("/api/skates", dto);

        // Assert
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var created = await response.Content
            .ReadFromJsonAsync<SkateResponseDto>();

        Assert.NotNull(created);
        Assert.True(created.Id > 0);
        Assert.Equal(dto.Type, created.Type);
        Assert.Equal(dto.Category, created.Category);
        Assert.Equal(dto.Color, created.Color);
        Assert.Equal(dto.Size, created.Size);
        Assert.Equal(dto.Quantity, created.TotalQuantity);
        Assert.Equal(dto.Quantity, created.AvailableQuantity);
        Assert.Equal(dto.StorageLocation, created.StorageLocation);

        // Gespeicherten Bestand erneut über die API abrufen
        var getResponse = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var skates = await getResponse.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);

        var saved = Assert.Single(skates);

        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(dto.Quantity, saved.TotalQuantity);
        Assert.Equal(dto.Quantity, saved.AvailableQuantity);
        Assert.Equal(dto.StorageLocation, saved.StorageLocation);
    }

    // Ungültige Eingabedaten mittels DTO-Validierung ablehnen
    [Theory]
    [InlineData(56, 4)]
    [InlineData(38, 11)]
    public async Task Create_ShouldRejectInvalidDto(
        int size, int quantity)
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var dto = CreateValidDto();
        dto.Size = size;
        dto.Quantity = quantity;

        // Act
        var response = await client.PostAsJsonAsync("/api/skates", dto);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // Fachlich ungültige Schlittschuhkombination ablehnen
    [Fact]
    public async Task Create_ShouldRejectInvalidCombination()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var dto = CreateValidDto();
        dto.Color = "Schwarz";

        // Act
        var response = await client.PostAsJsonAsync("/api/skates", dto);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(400, problem.Status);
        Assert.Equal("Ungültige Eingabedaten", problem.Title);
        Assert.Equal("/api/skates", problem.Instance);
        Assert.True(problem.Extensions.ContainsKey("traceId"));
        Assert.Equal("application/problem+json",
            response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(
            "Ungültige Kombination aus Typ, Kategorie und Farbe.",
            problem.Detail);
    }

    // Doppelte Bestandsposition im selben Regalfach ablehnen
    [Fact]
    public async Task Create_ShouldRejectDuplicate()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var dto = CreateValidDto();

        var firstResponse =
            await client.PostAsJsonAsync("/api/skates", dto);

        Assert.Equal(HttpStatusCode.Created, firstResponse.StatusCode);

        // Act
        var response = await client.PostAsJsonAsync("/api/skates", dto);

        // Assert
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(409, problem.Status);
        Assert.Equal("Konflikt bei der Verarbeitung", problem.Title);
        Assert.Equal("/api/skates", problem.Instance);
        Assert.True(problem.Extensions.ContainsKey("traceId"));
        Assert.Equal("application/problem+json",
            response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(
            "Schlittschuhe existieren bereits im Regalfach.",
            problem.Detail);
    }

    // Überbelegung eines Regalfachs über die API verhindern
    [Fact]
    public async Task Create_ShouldRejectExceededCapacity()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var firstResponse = await client.PostAsJsonAsync(
            "/api/skates", CreateValidDto());

        Assert.Equal(HttpStatusCode.Created, firstResponse.StatusCode);

        var dto = new CreateSkateDto
        {
            Type = "Eishockey",
            Category = "Herren",
            Color = "Rot",
            Size = 42,
            Quantity = 7,
            StorageLocation = "A1.1"
        };

        // Act
        var response = await client.PostAsJsonAsync("/api/skates", dto);

        // Assert
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(409, problem.Status);
        Assert.Equal("Konflikt bei der Verarbeitung", problem.Title);
        Assert.Equal(
            "Das Regalfach hat nicht genügend freie Slots.",
            problem.Detail);
    }

        // Bestand über die API erhöhen oder reduzieren
    [Theory]
    [InlineData(2, "increase", 6)]
    [InlineData(2, "decrease", 2)]
    public async Task UpdateQuantity_ShouldSaveAndReturnUpdatedSkate(
        int amount,
        string action,
        int expectedQuantity)
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var created = await CreateTestSkateAsync(client);

        var dto = new UpdateSkateQuantityDto
        {
            Amount = amount,
            Action = action
        };

        // Act
        var response = await client.PatchAsJsonAsync(
            $"/api/skates/{created.Id}/quantity", dto);

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var updated = await response.Content
            .ReadFromJsonAsync<SkateResponseDto>();

        Assert.NotNull(updated);
        Assert.Equal(created.Id, updated.Id);
        Assert.Equal(created.Type, updated.Type);
        Assert.Equal(created.Category, updated.Category);
        Assert.Equal(created.Color, updated.Color);
        Assert.Equal(created.Size, updated.Size);
        Assert.Equal(created.StorageLocation, updated.StorageLocation);
        Assert.Equal(expectedQuantity, updated.TotalQuantity);
        Assert.Equal(expectedQuantity, updated.AvailableQuantity);

        // Gespeicherte Bestandsänderung erneut über die API überprüfen
        var getResponse = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var skates = await getResponse.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);

        var saved = Assert.Single(skates);

        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(expectedQuantity, saved.TotalQuantity);
        Assert.Equal(expectedQuantity, saved.AvailableQuantity);
    }

    // Fachlich unzulässige Bestandsänderungen über die API ablehnen
    [Theory]
    [InlineData(7, "increase",
        "Das Regalfach hat nicht genügend freie Slots.")]
    [InlineData(4, "decrease",
        "Die Menge kann nicht reduziert werden. " +
        "Mindestens ein Paar muss im Gesamtbestand bleiben " +
        "und die Reduktionsmenge darf den verfügbaren " +
        "Bestand nicht überschreiten.")]
    public async Task UpdateQuantity_ShouldRejectQuantityConflict(
        int amount,
        string action,
        string expectedDetail)
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var created = await CreateTestSkateAsync(client);

        var dto = new UpdateSkateQuantityDto
        {
            Amount = amount,
            Action = action
        };

        // Act
        var response = await client.PatchAsJsonAsync(
            $"/api/skates/{created.Id}/quantity", dto);

        // Assert
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(409, problem.Status);
        Assert.Equal("Konflikt bei der Verarbeitung", problem.Title);
        Assert.Equal(expectedDetail, problem.Detail);

        // Unveränderten Bestand nach abgelehnter Anfrage überprüfen
        var getResponse = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var skates = await getResponse.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);

        var saved = Assert.Single(skates);

        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(created.TotalQuantity, saved.TotalQuantity);
        Assert.Equal(created.AvailableQuantity, saved.AvailableQuantity);
    }

    // Ungültige Bestandsänderungsdaten mittels DTO-Validierung ablehnen
    [Theory]
    [InlineData(0, "increase", "Amount")]
    [InlineData(-1, "decrease", "Amount")]
    [InlineData(1, "update", "Action")]
    [InlineData(1, "", "Action")]
    public async Task UpdateQuantity_ShouldRejectInvalidDto(
        int amount,
        string action,
        string expectedField)
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var created = await CreateTestSkateAsync(client);

        var dto = new UpdateSkateQuantityDto
        {
            Amount = amount,
            Action = action
        };

        // Act
        var response = await client.PatchAsJsonAsync(
            $"/api/skates/{created.Id}/quantity", dto);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ValidationProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(400, problem.Status);
        Assert.Contains(expectedField, problem.Errors.Keys);
    }

    // Bestandsänderung bei unbekannter Bestands-ID ablehnen
    [Fact]
    public async Task UpdateQuantity_ShouldReturnNotFound()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var dto = new UpdateSkateQuantityDto
        {
            Amount = 1,
            Action = "increase"
        };

        // Act
        var response = await client.PatchAsJsonAsync(
            "/api/skates/99999/quantity", dto);

        // Assert
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(404, problem.Status);
        Assert.Equal("Schlittschuhe nicht gefunden", problem.Title);
        Assert.Equal(
            "Bestands-ID #99999 existiert nicht.",
            problem.Detail);
    }

    // Lagerortwechsel über die API durchführen und gespeicherten Bestand prüfen
    [Theory]
    [InlineData("B1.1")]
    [InlineData("A1.1")]
    public async Task UpdateStorage_ShouldSaveAndReturnUpdatedSkate(
        string targetCode)
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var created = await CreateTestSkateAsync(client);

        var dto = new UpdateSkateStorageDto
        {
            StorageLocation = targetCode
        };

        // Act
        var response = await client.PatchAsJsonAsync(
            $"/api/skates/{created.Id}/storage", dto);

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var updated = await response.Content
            .ReadFromJsonAsync<SkateResponseDto>();

        Assert.NotNull(updated);
        Assert.Equal(created.Id, updated.Id);
        Assert.Equal(created.Type, updated.Type);
        Assert.Equal(created.Category, updated.Category);
        Assert.Equal(created.Color, updated.Color);
        Assert.Equal(created.Size, updated.Size);
        Assert.Equal(created.TotalQuantity, updated.TotalQuantity);
        Assert.Equal(created.AvailableQuantity, updated.AvailableQuantity);
        Assert.Equal(targetCode, updated.StorageLocation);

        // Gespeicherten Lagerort erneut über die API überprüfen
        var getResponse = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var skates = await getResponse.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);

        var saved = Assert.Single(skates);

        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(created.TotalQuantity, saved.TotalQuantity);
        Assert.Equal(created.AvailableQuantity, saved.AvailableQuantity);
        Assert.Equal(targetCode, saved.StorageLocation);
    }

    // Lagerortwechsel bei Kapazitäts- oder Duplikatkonflikten ablehnen
    [Theory]
    [InlineData(false, "Das Regalfach hat nicht genügend freie Slots.")]
    [InlineData(true, "Schlittschuhe existieren bereits im Regalfach.")]
    public async Task UpdateStorage_ShouldRejectStorageConflict(
        bool duplicate,
        string expectedDetail)
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var created = await CreateTestSkateAsync(client);

        // Zielregalfach abhängig vom gewünschten Konflikt belegen
        var targetDto = new CreateSkateDto
        {
            Type = duplicate ? "Eiskunstlauf" : "Eishockey",
            Category = duplicate ? "Damen" : "Herren",
            Color = duplicate ? "Weiß" : "Rot",
            Size = duplicate ? 38 : 42,
            Quantity = duplicate ? 4 : 7,
            StorageLocation = "B1.1"
        };

        var targetResponse = await client.PostAsJsonAsync(
            "/api/skates", targetDto);

        Assert.Equal(HttpStatusCode.Created, targetResponse.StatusCode);

        var targetSkate = await targetResponse.Content
            .ReadFromJsonAsync<SkateResponseDto>();

        Assert.NotNull(targetSkate);

        var dto = new UpdateSkateStorageDto
        {
            StorageLocation = "B1.1"
        };

        // Act
        var response = await client.PatchAsJsonAsync(
            $"/api/skates/{created.Id}/storage", dto);

        // Assert
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(409, problem.Status);
        Assert.Equal("Konflikt bei der Verarbeitung", problem.Title);
        Assert.Equal(expectedDetail, problem.Detail);

        // Unveränderte Bestände nach abgelehntem Lagerortwechsel überprüfen
        var getResponse = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var skates = await getResponse.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);
        Assert.Equal(2, skates.Count);

        var savedSource = Assert.Single(
            skates, s => s.Id == created.Id);

        var savedTarget = Assert.Single(
            skates, s => s.Id == targetSkate.Id);

        Assert.Equal("A1.1", savedSource.StorageLocation);
        Assert.Equal(created.TotalQuantity, savedSource.TotalQuantity);
        Assert.Equal(created.AvailableQuantity, savedSource.AvailableQuantity);

        Assert.Equal("B1.1", savedTarget.StorageLocation);
        Assert.Equal(targetSkate.TotalQuantity, savedTarget.TotalQuantity);
        Assert.Equal(targetSkate.AvailableQuantity, savedTarget.AvailableQuantity);
    }

    // Ungültige Zielregalfachcodes mittels DTO-Validierung ablehnen
    [Theory]
    [InlineData("D1.1")]
    [InlineData("")]
    [InlineData("b1.1")]
    [InlineData(null)]
    public async Task UpdateStorage_ShouldRejectInvalidDto(
        string? code)
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var created = await CreateTestSkateAsync(client);

        var dto = new UpdateSkateStorageDto
        {
            StorageLocation = code!
        };

        // Act
        var response = await client.PatchAsJsonAsync(
            $"/api/skates/{created.Id}/storage", dto);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ValidationProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(400, problem.Status);
        Assert.Contains("StorageLocation", problem.Errors.Keys);

        // Sicherstellen, dass der ursprüngliche Lagerort erhalten bleibt
        var getResponse = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var skates = await getResponse.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);

        var saved = Assert.Single(skates);

        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(created.StorageLocation, saved.StorageLocation);
        Assert.Equal(created.TotalQuantity, saved.TotalQuantity);
        Assert.Equal(created.AvailableQuantity, saved.AvailableQuantity);
    }

    // Lagerortwechsel bei unbekannter Bestands-ID ablehnen
    [Fact]
    public async Task UpdateStorage_ShouldReturnNotFound()
    {
        // Arrange
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var dto = new UpdateSkateStorageDto
        {
            StorageLocation = "B1.1"
        };

        // Act
        var response = await client.PatchAsJsonAsync(
            "/api/skates/99999/storage", dto);

        // Assert
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(404, problem.Status);
        Assert.Equal("Schlittschuhe nicht gefunden", problem.Title);
        Assert.Equal(
            "Bestands-ID #99999 existiert nicht.",
            problem.Detail);
    }

    // Vollständig verfügbaren Bestand über die API löschen
    [Fact]
    public async Task Delete_ShouldRemoveSkateAndReleaseCapacity()
    {
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var created = await CreateTestSkateAsync(client);

        // Bestand über den DELETE-Endpunkt löschen
        var response = await client.DeleteAsync(
            $"/api/skates/{created.Id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsStringAsync());

        // Bestand erneut über die API abrufen
        var getResponse = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var skates = await getResponse.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);
        Assert.Empty(skates);

        // Freigegebene Lagerkapazität überprüfen
        var storageResponse = await client.GetAsync("/api/storage");

        Assert.Equal(HttpStatusCode.OK, storageResponse.StatusCode);

        var locations = await storageResponse.Content
            .ReadFromJsonAsync<List<StorageLocationResponseDto>>();

        Assert.NotNull(locations);

        var location = Assert.Single(
            locations, r => r.Code == created.StorageLocation);

        Assert.Equal(0, location.OccupiedPairs);
        Assert.Equal(10, location.FreeCapacity);

        // Erneute Löschung desselben Bestands ablehnen
        var repeatedResponse = await client.DeleteAsync(
            $"/api/skates/{created.Id}");

        Assert.Equal(
            HttpStatusCode.NotFound,
            repeatedResponse.StatusCode);

        var problem = await repeatedResponse.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(404, problem.Status);
        Assert.Equal("Schlittschuhe nicht gefunden", problem.Title);
        Assert.Equal(
            $"Bestands-ID #{created.Id} existiert nicht.",
            problem.Detail);
    }

    // Löschung bei ausgeliehenen Paaren über die API verhindern
    [Fact]
    public async Task Delete_ShouldRejectSkateWithActiveRental()
    {
        using var factory = new TestWebApplicationFactory();
        using var client = factory.CreateClient();

        var created = await CreateTestSkateAsync(client);

        // Aktive Ausleihe über den regulären API-Endpunkt erstellen
        var rentalResponse = await client.PostAsJsonAsync(
            "/api/rentals",
            new CreateRentalDto
            {
                SkateId = created.Id
            });

        Assert.Equal(
            HttpStatusCode.Created,
            rentalResponse.StatusCode);

        var rental = await rentalResponse.Content
            .ReadFromJsonAsync<RentalResponseDto>();

        Assert.NotNull(rental);

        // Löschung trotz aktiver Ausleihe versuchen
        var response = await client.DeleteAsync(
            $"/api/skates/{created.Id}");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);

        var problem = await response.Content
            .ReadFromJsonAsync<ProblemDetails>();

        Assert.NotNull(problem);
        Assert.Equal(409, problem.Status);
        Assert.Equal("Konflikt bei der Verarbeitung", problem.Title);
        Assert.Equal($"/api/skates/{created.Id}", problem.Instance);
        Assert.True(problem.Extensions.ContainsKey("traceId"));
        Assert.Equal(
            "application/problem+json",
            response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(
            "Schlittschuhe können nur gelöscht werden, " +
            "wenn alle Paare verfügbar sind.",
            problem.Detail);

        // Unveränderten Bestand überprüfen
        var getResponse = await client.GetAsync("/api/skates");

        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);

        var skates = await getResponse.Content
            .ReadFromJsonAsync<List<SkateResponseDto>>();

        Assert.NotNull(skates);

        var saved = Assert.Single(skates);

        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(created.TotalQuantity, saved.TotalQuantity);
        Assert.Equal(
            created.AvailableQuantity - 1,
            saved.AvailableQuantity);

        // Aktive Ausleihe muss weiterhin vorhanden sein
        var rentalsResponse = await client.GetAsync("/api/rentals");

        Assert.Equal(HttpStatusCode.OK, rentalsResponse.StatusCode);

        var rentals = await rentalsResponse.Content
            .ReadFromJsonAsync<List<RentalResponseDto>>();

        Assert.NotNull(rentals);

        var savedRental = Assert.Single(rentals);

        Assert.Equal(rental.Id, savedRental.Id);
        Assert.Equal(created.Id, savedRental.SkateId);
        Assert.Equal(rental.ReturnCode, savedRental.ReturnCode);
    }

    // Vorhandenen Schlittschuhbestand für Bestandsänderungstests erstellen
    private static async Task<SkateResponseDto> CreateTestSkateAsync(
        HttpClient client)
    {
        var response = await client.PostAsJsonAsync(
            "/api/skates", CreateValidDto());

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var created = await response.Content
            .ReadFromJsonAsync<SkateResponseDto>();

        Assert.NotNull(created);

        return created;
    }

    // Gültige Eingabedaten für die API-Tests bereitstellen
    private static CreateSkateDto CreateValidDto()
    {
        return new CreateSkateDto
        {
            Type = "Eiskunstlauf",
            Category = "Damen",
            Color = "Weiß",
            Size = 38,
            Quantity = 4,
            StorageLocation = "A1.1"
        };
    }
}