using backend.Domain.Rules;
using Xunit;

namespace Backend.Tests;

// Automatisierte Tests für die Regalfachregeln
public class StorageRulesTests
{
    // Gültige Regalfachcodes akzeptieren
    [Theory]
    [InlineData("A1.1")]
    [InlineData("B2.3")]
    [InlineData("C3.3")]
    [InlineData("a1.1")]
    [InlineData(" A1.1 ")]
    public void ValidCode_ShouldReturnTrue(string code)
    {
        Assert.True(StorageRules.IsValidCode(code));
    }

    // Ungültige Regalfachcodes ablehnen
    [Theory]
    [InlineData("D1.1")]
    [InlineData("A4.1")]
    [InlineData("A1.4")]
    [InlineData("A11")]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void InvalidCode_ShouldReturnFalse(string? code)
    {
        Assert.False(StorageRules.IsValidCode(code));
    }

    // Zusätzliche Paare bei ausreichender Regalfachkapazität erlauben
    [Theory]
    [InlineData(0, 5, 10)]
    [InlineData(0, 10, 10)]
    [InlineData(5, 5, 10)]
    [InlineData(9, 1, 10)]
    public void EnoughCapacity_ShouldReturnTrue(
        int occupied, int additional, int maximum)
    {
        Assert.True(StorageRules.HasEnoughCapacity(
            occupied, additional, maximum));
    }

    // Regalfachüberbelegung und ungültige Kapazitätswerte verhindern
    [Theory]
    [InlineData(5, 6, 10)]
    [InlineData(10, 1, 10)]
    [InlineData(9, 2, 10)]
    [InlineData(-1, 5, 10)]
    [InlineData(0, -1, 10)]
    [InlineData(0, 1, 0)]
    [InlineData(int.MaxValue, 1, 10)]
    public void ExceededCapacity_ShouldReturnFalse(
        int occupied, int additional, int maximum)
    {
        Assert.False(StorageRules.HasEnoughCapacity(
            occupied, additional, maximum));
    }
}