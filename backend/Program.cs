using backend.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using backend.Application.Services;
using backend.Infrastructure.Persistence.Seed;
using backend.Application.Interfaces;
using backend.Infrastructure.Repositories;
using backend.Infrastructure.Api;

var builder = WebApplication.CreateBuilder(args);

// Datenbankverbindung konfigurieren
var connectionString = builder.Configuration
    .GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Datenbankverbindung fehlt.");

var relativePath = new Microsoft.Data.Sqlite.SqliteConnectionStringBuilder(connectionString).DataSource;

var databasePath = Path.GetFullPath(
    Path.Combine(builder.Environment.ContentRootPath, relativePath)
);

Directory.CreateDirectory(Path.GetDirectoryName(databasePath)!);

// DbContext mit SQLite registrieren
builder.Services.AddDbContext<SkateDbContext>(options =>
    options.UseSqlite($"Data Source={databasePath}")
);

// Services und Repositories registrieren
builder.Services.AddScoped<SkateService>();
builder.Services.AddScoped<RentalService>();
builder.Services.AddScoped<StorageService>();
builder.Services.AddScoped<ISkateRepository, SkateRepository>();
builder.Services.AddScoped<IRentalRepository, RentalRepository>();
builder.Services.AddScoped<IStorageRepository, StorageRepository>();
builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();

// Controllers für REST-API registrieren
builder.Services.AddControllers();

// Zentrale Fehlerbehandlung und standardisierte ProblemDetails-Antworten registrieren
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();

// OpenAPI-Beschreibung für die Entwicklung bereitstellen
builder.Services.AddOpenApi();

var app = builder.Build();

// Zentrale Fehlerbehandlung für eingehende HTTP-Anfragen aktivieren
app.UseExceptionHandler();

// Datenbankmigrationen beim Anwendungsstart anwenden
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider
        .GetRequiredService<SkateDbContext>();

    await db.Database.MigrateAsync();

    // Lagerorte initialisieren
    await StorageLocationSeeder.SeedAsync(db);
}

// OpenAPI in der Entwicklungsumgebung aktivieren
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapControllers();

app.Run();

// Integrationstests zugänglich machen
public partial class Program { }