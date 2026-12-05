using System.ComponentModel.DataAnnotations;

namespace backend.Application.DTOs.Rentals;

public class ReturnSkateDto
{
    // Rückgabecode auf Vollständigkeit und gültiges Format prüfen
    [Required(ErrorMessage = "Der Rückgabecode ist erforderlich.")]
    [RegularExpression(
        @"^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$",
        ErrorMessage = "Der Rückgabecode muss dem Format XXXX-XXXX entsprechen."
    )]
    public string ReturnCode { get; set; } = string.Empty;
}