using backend.Application.DTOs.Rentals;
using backend.Application.Services;
using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers;

[ApiController]
[Route("api/rentals")]
public class RentalsController : ControllerBase
{
    private readonly RentalService _rentalService;

    public RentalsController(RentalService rentalService)
    {
        _rentalService = rentalService;
    }

    // Alle aktiven Ausleihen abrufen
    [HttpGet]
    public async Task<ActionResult<List<RentalResponseDto>>> GetAll()
    {
        var rentals = await _rentalService.GetAllAsync();
        return Ok(rentals);
    }

    // Schlittschuhe ausleihen und Rückgabecode zurückgeben
    [HttpPost]
    public async Task<ActionResult<RentalResponseDto>> Create(
        CreateRentalDto dto)
    {
        try
        {
            var rental = await _rentalService.CreateAsync(dto);

            return StatusCode(
                StatusCodes.Status201Created,
                rental);
        }
        // Ungültige Eingabedaten
        catch (ArgumentException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status400BadRequest,
                title: "Ungültige Eingabedaten",
                detail: ex.Message);
        }
        // Konflikt bei der Durchführung der Ausleihe
        catch (InvalidOperationException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Ausleihkonflikt",
                detail: ex.Message);
        }
    }

    // Ausgeliehene Schlittschuhe anhand des Rückgabecodes zurückgeben
    [HttpPost("return")]
    public async Task<ActionResult<ReturnResponseDto>> Return(
        ReturnSkateDto dto)
    {
        try
        {
            var result = await _rentalService.ReturnAsync(dto);

            // Unbekannten oder bereits verwendeten Rückgabecode ablehnen
            if (result is null)
            {
                return Problem(
                    statusCode: StatusCodes.Status404NotFound,
                    title: "Ausleihe nicht gefunden",
                    detail: "Kein aktiver Ausleihvorgang mit diesem Rückgabecode gefunden.");
            }

            // Rückgabeinformationen einschließlich aktuellem Regalfach zurückgeben
            return Ok(result);
        }
        // Ungültige Eingabedaten
        catch (ArgumentException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status400BadRequest,
                title: "Ungültige Eingabedaten",
                detail: ex.Message);
        }
        // Konflikt bei der Durchführung der Rückgabe
        catch (InvalidOperationException ex)
        {
            return Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Rückgabekonflikt",
                detail: ex.Message);
        }
    }
}