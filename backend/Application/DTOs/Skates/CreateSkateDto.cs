using System.ComponentModel.DataAnnotations;
using backend.Domain.Rules;

namespace backend.Application.DTOs.Skates;

public class CreateSkateDto
{
    // Verpflichtende Schlittschuheigenschaften
    [Required(ErrorMessage = "Der Schlittschuhtyp ist erforderlich.")]
    public string Type { get; set; } = string.Empty;

    [Required(ErrorMessage = "Die Kategorie ist erforderlich.")]
    public string Category { get; set; } = string.Empty;

    [Required(ErrorMessage = "Die Farbe ist erforderlich.")]
    public string Color { get; set; } = string.Empty;

    // Zulässige Schuhgröße
    [Range(
        SkateRules.MinSize,
        SkateRules.MaxSize,
        ErrorMessage = "Die Schuhgröße muss zwischen {1} und {2} liegen."
    )]
    public int Size { get; set; }

    // Zulässige Erfassungsmenge
    [Range(
        1,
        SkateRules.MaxInitialQuantity,
        ErrorMessage = "Die Erfassungsmenge muss zwischen {1} und {2} Paaren liegen."
    )]
    public int Quantity { get; set; }

    // Verpflichtender Regalfachcode
    [Required(ErrorMessage = "Der Lagerort ist erforderlich.")]
    public string StorageLocation { get; set; } = string.Empty;
}