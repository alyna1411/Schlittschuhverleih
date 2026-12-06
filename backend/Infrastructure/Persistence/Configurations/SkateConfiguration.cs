using backend.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Infrastructure.Persistence.Configurations;

public class SkateConfiguration : IEntityTypeConfiguration<Skate>
{
    public void Configure(EntityTypeBuilder<Skate> builder)
    {
        // Tabellenname und Check Constraints
        builder.ToTable("Skates", table =>
        {
            // Gültige Bestandsmengen auf Datenbankebene absichern
            table.HasCheckConstraint(
                "CK_Skates_Quantities",
                "\"TotalQuantity\" >= 1 AND " +
                "\"AvailableQuantity\" >= 0 AND " +
                "\"AvailableQuantity\" <= \"TotalQuantity\"");

            // Zulässige Schuhgrößen auf Datenbankebene absichern
            table.HasCheckConstraint(
                "CK_Skates_Size",
                "\"Size\" BETWEEN 20 AND 55");

            // Zulässige Kombinationen aus Typ, Kategorie und Farbe absichern
            table.HasCheckConstraint(
                "CK_Skates_Combination",
                "(" +
                    "(\"Type\" = 'Eiskunstlauf' AND (" +
                        "(\"Category\" = 'Damen' AND \"Color\" = 'Weiß') OR " +
                        "(\"Category\" = 'Herren' AND \"Color\" = 'Schwarz') OR " +
                        "(\"Category\" = 'Kinder' AND \"Color\" IN ('Weiß', 'Schwarz'))" +
                    ")) OR " +
                    "(\"Type\" = 'Eishockey' AND " +
                        "\"Category\" IN ('Damen', 'Herren', 'Kinder') AND " +
                        "\"Color\" = 'Rot') OR " +
                    "(\"Type\" = 'Freizeit' AND " +
                        "\"Category\" = 'Unisex' AND " +
                        "\"Color\" = 'Blau')" +
                ")");
        });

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