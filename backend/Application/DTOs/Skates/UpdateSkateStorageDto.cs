using System.ComponentModel.DataAnnotations;
using backend.Domain.Rules;

namespace backend.Application.DTOs.Skates;

public class UpdateSkateStorageDto
{
    // Zielregalfach für den Lagerortwechsel
    [Required(ErrorMessage = "Der Zielregalfachcode ist erforderlich.")]
    [RegularExpression(
        StorageRules.StorageCodePattern,
        ErrorMessage = "Ungültiger Regalfachcode."
    )]
    public string StorageLocation { get; set; } = string.Empty;
}