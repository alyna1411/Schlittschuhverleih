using System.ComponentModel.DataAnnotations;

namespace backend.Application.DTOs.Skates;

public class CreateSkateDto
{
    // Verpflichtende Schlittschuheigenschaften
    [Required]
    public string Type { get; set; } = string.Empty;

    [Required]
    public string Category { get; set; } = string.Empty;

    [Required]
    public string Color { get; set; } = string.Empty;

    // Zulässige Schuhgröße (GR06)
    [Range(20, 55)]
    public int Size { get; set; }

    // Zulässige Erfassungsmenge (GR07)
    [Range(1, 10)]
    public int Quantity { get; set; }

    // Verpflichtender Regalfachcode
    [Required]
    public string StorageLocation { get; set; } = string.Empty;
}