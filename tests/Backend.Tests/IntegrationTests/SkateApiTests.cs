using System.Net;
using System.Net.Http.Json;
using backend.Application.DTOs.Skates;
using Microsoft.AspNetCore.Mvc;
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
        Assert.Equal(
            "Das Regalfach hat nicht genügend freie Slots.",
            problem.Detail);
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