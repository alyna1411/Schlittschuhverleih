using backend.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace backend.Infrastructure.Persistence.Configurations;

public class StorageLocationConfiguration
    : IEntityTypeConfiguration<StorageLocation>
{
    public void Configure(EntityTypeBuilder<StorageLocation> builder)
    {
        // Primärschlüssel
        builder.HasKey(r => r.Id);

        builder.ToTable(table =>
        {
            // Maximale Regalfachkapazität auf Datenbankebene absichern
            table.HasCheckConstraint(
                "CK_StorageLocations_MaxCapacity",
                "\"MaxCapacity\" >= 1");

            // Zulässiges Regalfachcodeformat auf Datenbankebene absichern
            table.HasCheckConstraint(
                "CK_StorageLocations_Code",
                "\"Code\" GLOB '[ABC][1-3].[1-3]'");
        });

        // Regalfachcode ist verpflichtend
        builder.Property(r => r.Code)
            .IsRequired();

        // Jeder Regalfachcode darf nur einmal existieren
        builder.HasIndex(r => r.Code)
            .IsUnique();

        // Maximale Kapazität eines Regalfachs
        builder.Property(r => r.MaxCapacity)
            .IsRequired()
            .HasDefaultValue(10);
    }
}