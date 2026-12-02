using backend.Application.DTOs.Skates;
using backend.Application.Services;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/skates")]
public class SkatesController : ControllerBase
{
    private readonly SkateService _skateService;

    public SkatesController(SkateService skateService)
    {
        _skateService = skateService;
    }

    // Gesamten Schlittschuhbestand abrufen
    [HttpGet]
    public async Task<ActionResult<List<SkateResponseDto>>> GetAll()
    {
        var skates = await _skateService.GetAllAsync();
        return Ok(skates);
    }

    // Neue Schlittschuhe zum Bestand hinzufügen
    [HttpPost]
    public async Task<ActionResult<SkateResponseDto>> Create(
        CreateSkateDto dto)
    {
        try
        {
            var skate = await _skateService.CreateAsync(dto);

            return StatusCode(
                StatusCodes.Status201Created,
                skate);
        }
        // Ungültige Eingabedaten
        catch (ArgumentException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status400BadRequest,
                title: "Ungültige Eingabedaten",
                detail: ex.Message);
        }
        // Konflikt mit dem vorhandenen Bestand oder der Lagerkapazität
        catch (InvalidOperationException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Bestandskonflikt",
                detail: ex.Message);
        }
    }

    // Schlittschuhbestand erhöhen oder reduzieren
    [HttpPatch("{id:int}/quantity")]
    public async Task<ActionResult<SkateResponseDto>> UpdateQuantity(
        int id,
        UpdateSkateQuantityDto dto)
    {
        try
        {
            var skate = await _skateService.UpdateQuantityAsync(id, dto);

            // Nicht vorhandenen Schlittschuhbestand melden
            if (skate is null)
            {
                return Problem(
                    statusCode: StatusCodes.Status404NotFound,
                    title: "Schlittschuhe nicht gefunden",
                    detail: $"Schlittschuh-ID #{id} existiert nicht.");
            }

            return Ok(skate);
        }
        // Ungültige Eingabedaten
        catch (ArgumentException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status400BadRequest,
                title: "Ungültige Eingabedaten",
                detail: ex.Message);
        }
        // Konflikt mit dem vorhandenen Bestand oder der Lagerkapazität
        catch (InvalidOperationException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Bestandskonflikt",
                detail: ex.Message);
        }
    }

    // Vorhandene Schlittschuhe in ein anderes Regalfach verschieben
    [HttpPatch("{id:int}/storage")]
    public async Task<ActionResult<SkateResponseDto>> UpdateStorage(
        int id,
        UpdateSkateStorageDto dto)
    {
        try
        {
            var skate = await _skateService.UpdateStorageAsync(id, dto);

            // Nicht vorhandenen Schlittschuhbestand melden
            if (skate is null)
            {
                return Problem(
                    statusCode: StatusCodes.Status404NotFound,
                    title: "Schlittschuhe nicht gefunden",
                    detail: $"Schlittschuh-ID #{id} existiert nicht.");
            }

            return Ok(skate);
        }
        // Ungültige Eingabedaten
        catch (ArgumentException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status400BadRequest,
                title: "Ungültige Eingabedaten",
                detail: ex.Message);
        }
        // Konflikt mit dem vorhandenen Bestand oder der Lagerkapazität
        catch (InvalidOperationException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Bestandskonflikt",
                detail: ex.Message);
        }
    }
}