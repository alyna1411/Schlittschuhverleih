using backend.Domain.Rules;
using Xunit;

namespace Backend.Tests;

// Automatisierte Tests für die Schlittschuhregeln
public class SkateRulesTests
{
    // Gültige Kombinationen aus Typ, Kategorie und Farbe akzeptieren
    [Theory]
    [InlineData("Eiskunstlauf", "Damen", "Weiß")]
    [InlineData("Eiskunstlauf", "Herren", "Schwarz")]
    [InlineData("Eiskunstlauf", "Kinder", "Weiß")]
    [InlineData("Eiskunstlauf", "Kinder", "Schwarz")]
    [InlineData("Eishockey", "Damen", "Rot")]
    [InlineData("Eishockey", "Herren", "Rot")]
    [InlineData("Eishockey", "Kinder", "Rot")]
    [InlineData("Freizeit", "Unisex", "Blau")]
    [InlineData(" EISKUNSTLAUF ", "damen", "weiss")]
    public void ValidCombination_ShouldReturnTrue(
        string type, string category, string color)
    {
        Assert.True(
            SkateRules.IsValidCombination(type, category, color));
    }

    // Ungültige Schlittschuhkombinationen ablehnen
    [Theory]
    [InlineData("Eiskunstlauf", "Damen", "Rot")]
    [InlineData("Eishockey", "Herren", "Blau")]
    [InlineData("Freizeit", "Damen", "Blau")]
    [InlineData("Freizeit", "Unisex", "Rot")]
    [InlineData("Unbekannt", "Damen", "Weiß")]
    [InlineData("Eiskunstlauf", "Unisex", "Weiß")]
    [InlineData("", "Damen", "Weiß")]
    public void InvalidCombination_ShouldReturnFalse(
        string type, string category, string color)
    {
        Assert.False(
            SkateRules.IsValidCombination(type, category, color));
    }

    // Schuhgrößen von 20 bis 55 erlauben
    [Theory]
    [InlineData(20)]
    [InlineData(38)]
    [InlineData(55)]
    public void ValidSize_ShouldReturnTrue(int size)
    {
        Assert.True(SkateRules.IsValidSize(size));
    }

    // Schuhgrößen außerhalb des erlaubten Bereichs ablehnen
    [Theory]
    [InlineData(19)]
    [InlineData(56)]
    public void InvalidSize_ShouldReturnFalse(int size)
    {
        Assert.False(SkateRules.IsValidSize(size));
    }

    // Anfangsbestände zwischen 1 und 10 Paaren erlauben
    [Theory]
    [InlineData(1)]
    [InlineData(5)]
    [InlineData(10)]
    public void ValidInitialQuantity_ShouldReturnTrue(int quantity)
    {
        Assert.True(
            SkateRules.IsValidInitialQuantity(quantity));
    }

    // Ungültige Anfangsbestände ablehnen
    [Theory]
    [InlineData(0)]
    [InlineData(11)]
    [InlineData(-1)]
    public void InvalidInitialQuantity_ShouldReturnFalse(int quantity)
    {
        Assert.False(
            SkateRules.IsValidInitialQuantity(quantity));
    }
}