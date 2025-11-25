import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger, INestApplication } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder, OpenAPIObject } from '@nestjs/swagger';
import * as fs from 'fs';
import { load } from 'js-yaml';
import * as path from 'path';
import { AppModule } from './app.module';
import { CorrelationIdInterceptor } from './common/interceptors';

async function bootstrap() {
  const keyPath = process.env.TLS_KEY_PATH || '/app/keys/matchmaking-key.pem';
  const certPath =
    process.env.TLS_CERT_PATH || '/app/keys/matchmaking-cert.pem';

  const httpsOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };

  const app = await NestFactory.create(AppModule, {
    httpsOptions,
  });

  const logger = new Logger('Bootstrap');

  // Global interceptors
  app.useGlobalInterceptors(new CorrelationIdInterceptor());

  // Global validation pipe for DTO validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Enable CORS if needed (for development)
  app.enableCors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
  });

  // Global prefix
  app.setGlobalPrefix('api');

  // Setup Swagger UI
  setupSwagger(app, logger);

  const port = process.env.PORT || 3001;
  await app.listen(port);

  logger.log(
    `Matchmaking Service is running on: https://localhost:${port}/api`,
  );
  logger.log(`Health check available at: https://localhost:${port}/health`);
  logger.log(`API Documentation: https://localhost:${port}/api-docs`);
}

// Setup Swagger UI documentation
function setupSwagger(app: INestApplication, logger: Logger) {
  try {
    // Try to load the existing openapi.yaml file
    const openApiPath = path.join(__dirname, '..', 'openapi.yaml');

    if (fs.existsSync(openApiPath)) {
      const openApiContent = fs.readFileSync(openApiPath, 'utf8');
      const openApiDocument = load(openApiContent) as OpenAPIObject;

      SwaggerModule.setup('api-docs', app, openApiDocument, {
        customSiteTitle: 'Matchmaking Service API',
        customCss: '.swagger-ui .topbar { display: none }',
        swaggerOptions: {
          persistAuthorization: true,
          docExpansion: 'list',
          filter: true,
          showRequestDuration: true,
        },
      });

      logger.log('Swagger UI loaded from openapi.yaml');
    } else {
      // Fallback: Generate documentation from decorators
      logger.warn('openapi.yaml not found, generating from decorators');

      const config = new DocumentBuilder()
        .setTitle('Matchmaking Service API')
        .setDescription(
          'Microservice for managing game lobbies and matchmaking',
        )
        .setVersion('1.0.0')
        .addBearerAuth()
        .addServer('https://localhost:3001/api', 'Local development')
        .addServer('https://matchmaking-service:3001/api', 'Docker network')
        .build();

      const document = SwaggerModule.createDocument(app, config);
      SwaggerModule.setup('api-docs', app, document, {
        customSiteTitle: 'Matchmaking Service API',
        swaggerOptions: {
          persistAuthorization: true,
        },
      });
    }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error';
    logger.error('Failed to setup Swagger UI:', errorMessage);
  }
}

bootstrap().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});
