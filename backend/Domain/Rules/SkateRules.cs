namespace backend.Domain.Rules;

public static class SkateRules
{
    // Zulässige Schuhgrößen und maximale Erfassungsmenge
    public const int MinSize = 20;
    public const int MaxSize = 55;
    public const int MaxInitialQuantity = 10;

    // Prüfung der zulässigen Schuhgröße (GR06)
    public static bool IsValidSize(int size)
    {
        return size >= MinSize && size <= MaxSize;
    }

    // Prüfung der zulässigen Erfassungsmenge (GR07)
    public static bool IsValidInitialQuantity(int quantity)
    {
        return quantity >= 1 && quantity <= MaxInitialQuantity;
    }

    // Prüfung der zulässigen Kombination aus Typ, Kategorie und Farbe (GR02-GR05)
    public static bool IsValidCombination(
        string type,
        string category,
        string color)
    {
        if (string.IsNullOrWhiteSpace(type) ||
            string.IsNullOrWhiteSpace(category) ||
            string.IsNullOrWhiteSpace(color))
        {
            return false;
        }

        // Eingaben für einen einheitlichen Vergleich normalisieren
        string t = type.Trim().ToLowerInvariant();
        string c = category.Trim().ToLowerInvariant();
        string f = color.Trim().ToLowerInvariant();

        return t switch
        {
            "eiskunstlauf" => c switch
            {
                "damen" => f is "weiß" or "weiss",
                "herren" => f == "schwarz",
                "kinder" => f is "weiß" or "weiss" or "schwarz",
                _ => false
            },

            "eishockey" =>
                (c is "damen" or "herren" or "kinder") &&
                f == "rot",

            "freizeit" =>
                c == "unisex" &&
                f == "blau",

            _ => false
        };
    }
}