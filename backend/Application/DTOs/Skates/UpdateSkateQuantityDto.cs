using System.ComponentModel.DataAnnotations;

namespace backend.Application.DTOs.Skates;

public class UpdateSkateQuantityDto
{
    // Positive Anzahl der hinzuzufügenden oder zu entfernenden Paare
    [Range(1, int.MaxValue)]
    public int Amount { get; set; }

    // Art der Bestandsänderung: Erhöhung oder Reduzierung
    [Required]
    [RegularExpression("^(increase|decrease)$")]
    public string Action { get; set; } = string.Empty;
}