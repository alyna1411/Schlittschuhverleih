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
}