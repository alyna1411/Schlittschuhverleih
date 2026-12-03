using backend.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Infrastructure.Persistence.Configurations;

public class RentalConfiguration : IEntityTypeConfiguration<Rental>
{
    public void Configure(EntityTypeBuilder<Rental> builder)
    {
        // Tabellenname
        builder.ToTable("Rentals");

        // Primärschlüssel
        builder.HasKey(r => r.Id);

        // Rückgabecode ist verpflichtend und eindeutig
        builder.Property(r => r.ReturnCode)
            .IsRequired()
            .HasMaxLength(9);

        builder.HasIndex(r => r.ReturnCode)
            .IsUnique();

        // Zeitpunkt der Ausleihe ist verpflichtend
        builder.Property(r => r.RentedAt)
            .IsRequired();

        // Jede Ausleihe gehört zu genau einer Bestandsposition
        builder.HasOne(r => r.Skate)
            .WithMany()
            .HasForeignKey(r => r.SkateId)
            .IsRequired()
            .OnDelete(DeleteBehavior.Restrict);
    }
}