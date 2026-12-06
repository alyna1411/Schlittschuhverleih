using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace backend.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddDataIntegrityConstraints : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddCheckConstraint(
                name: "CK_StorageLocations_Code",
                table: "StorageLocations",
                sql: "\"Code\" GLOB '[ABC][1-3].[1-3]'");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Skates_Combination",
                table: "Skates",
                sql: "((\"Type\" = 'Eiskunstlauf' AND ((\"Category\" = 'Damen' AND \"Color\" = 'Weiß') OR (\"Category\" = 'Herren' AND \"Color\" = 'Schwarz') OR (\"Category\" = 'Kinder' AND \"Color\" IN ('Weiß', 'Schwarz')))) OR (\"Type\" = 'Eishockey' AND \"Category\" IN ('Damen', 'Herren', 'Kinder') AND \"Color\" = 'Rot') OR (\"Type\" = 'Freizeit' AND \"Category\" = 'Unisex' AND \"Color\" = 'Blau'))");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Skates_Quantities",
                table: "Skates",
                sql: "\"TotalQuantity\" >= 1 AND \"AvailableQuantity\" >= 0 AND \"AvailableQuantity\" <= \"TotalQuantity\"");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Skates_Size",
                table: "Skates",
                sql: "\"Size\" BETWEEN 20 AND 55");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Rentals_ReturnCode",
                table: "Rentals",
                sql: "\"ReturnCode\" GLOB '[A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9]-[A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9]'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_StorageLocations_Code",
                table: "StorageLocations");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Skates_Combination",
                table: "Skates");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Skates_Quantities",
                table: "Skates");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Skates_Size",
                table: "Skates");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Rentals_ReturnCode",
                table: "Rentals");
        }
    }
}
