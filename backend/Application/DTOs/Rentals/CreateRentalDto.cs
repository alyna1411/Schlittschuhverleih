using System.ComponentModel.DataAnnotations;

namespace backend.Application.DTOs.Rentals;

public class CreateRentalDto
{
    // ID des auszuleihenden Schlittschuhbestands
    [Range(1, int.MaxValue)]
    public int SkateId { get; set; }
}