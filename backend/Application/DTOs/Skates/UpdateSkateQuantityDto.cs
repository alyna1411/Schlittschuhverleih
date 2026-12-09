using System.ComponentModel.DataAnnotations;

namespace backend.Application.DTOs.Skates;

public class UpdateSkateQuantityDto
{
    // Positive Anzahl der hinzuzufügenden oder zu entfernenden Paare
    [Range(1, int.MaxValue, ErrorMessage = "Die Änderungsmenge muss mindestens ein Paar betragen.")]
    public int Amount { get; set; }

    // Art der Bestandsänderung: Erhöhung oder Reduzierung
    [Required(ErrorMessage = "Die Art der Bestandsänderung ist erforderlich.")]
    [RegularExpression(
        "^(increase|decrease)$",
        ErrorMessage = "Ungültige Art der Bestandsänderung."
    )]
    public string Action { get; set; } = string.Empty;
}