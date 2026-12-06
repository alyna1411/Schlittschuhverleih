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
        var rental = await _rentalService.CreateAsync(dto);

        return StatusCode(
            StatusCodes.Status201Created,
            rental);
    }

    // Ausgeliehene Schlittschuhe anhand des Rückgabecodes zurückgeben
    [HttpPost("return")]
    public async Task<ActionResult<ReturnResponseDto>> Return(
        ReturnSkateDto dto)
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
}