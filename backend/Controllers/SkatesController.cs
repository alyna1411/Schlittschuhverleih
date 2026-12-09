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
        var skate = await _skateService.CreateAsync(dto);

        return StatusCode(
            StatusCodes.Status201Created,
            skate);
    }

    // Schlittschuhbestand erhöhen oder reduzieren
    [HttpPatch("{id:int}/quantity")]
    public async Task<ActionResult<SkateResponseDto>> UpdateQuantity(
        int id,
        UpdateSkateQuantityDto dto)
    {
        var skate = await _skateService.UpdateQuantityAsync(id, dto);

        // Nicht vorhandenen Schlittschuhbestand melden
        if (skate is null)
        {
            return SkateNotFound(id);
        }

        return Ok(skate);
    }

    // Vorhandene Schlittschuhe in ein anderes Regalfach verschieben
    [HttpPatch("{id:int}/storage")]
    public async Task<ActionResult<SkateResponseDto>> UpdateStorage(
        int id,
        UpdateSkateStorageDto dto)
    {
        var skate = await _skateService.UpdateStorageAsync(id, dto);

        // Nicht vorhandenen Schlittschuhbestand melden
        if (skate is null)
        {
            return SkateNotFound(id);
        }

        return Ok(skate);
    }

    // Schlittschuhe aus dem Bestand löschen
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        bool deleted = await _skateService.DeleteAsync(id);

        // Nicht vorhandenen Schlittschuhbestand melden
        if (!deleted)
        {
            return SkateNotFound(id);
        }

        // Erfolgreiche Löschung ohne Antwortinhalt bestätigen
        return NoContent();
    }

    // Einheitliche HTTP-Antwort für nicht vorhandene Schlittschuhbestände erzeugen
    private ObjectResult SkateNotFound(int id)
    {
        return Problem(
            statusCode: StatusCodes.Status404NotFound,
            title: "Schlittschuhe nicht gefunden",
            detail: $"Bestands-ID #{id} existiert nicht.");
    }
}