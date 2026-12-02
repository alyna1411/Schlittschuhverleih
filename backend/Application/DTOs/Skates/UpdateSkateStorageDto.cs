using System.ComponentModel.DataAnnotations;

namespace backend.Application.DTOs.Skates;

public class UpdateSkateStorageDto
{
    // Zielregalfach für den Lagerortwechsel
    [Required]
    [RegularExpression(
        @"^[ABC][1-3]\.[1-3]$",
        ErrorMessage = "Ungültiger Regalfachcode."
    )]
    public string StorageLocation { get; set; } = string.Empty;
}