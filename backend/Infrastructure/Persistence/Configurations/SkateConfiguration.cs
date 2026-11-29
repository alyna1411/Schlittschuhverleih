using backend.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Infrastructure.Persistence.Configurations;

public class SkateConfiguration : IEntityTypeConfiguration<Skate>
{
    public void Configure(EntityTypeBuilder<Skate> builder)
    {
        // Tabellenname
        builder.ToTable("Skates");

        // Primärschlüssel
        builder.HasKey(s => s.Id);

        // Pflichtfelder
        builder.Property(s => s.Type).IsRequired();
        builder.Property(s => s.Category).IsRequired();
        builder.Property(s => s.Color).IsRequired();

        // Ein Regalfach enthält mehrere Bestandspositionen
        builder.HasOne(s => s.StorageLocationEntity)
            .WithMany(r => r.Skates)
            .HasForeignKey(s => s.StorageLocationId)
            .IsRequired()
            .OnDelete(DeleteBehavior.Restrict);

        // Dasselbe Modell darf im selben Regalfach
        // nur einmal als Bestandsposition existieren
        builder.HasIndex(s => new
        {
            s.Type,
            s.Category,
            s.Color,
            s.Size,
            s.StorageLocationId
        }).IsUnique();
    }
}