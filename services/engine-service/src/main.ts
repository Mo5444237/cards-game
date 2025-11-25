import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger, INestApplication } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder, OpenAPIObject } from '@nestjs/swagger';
import * as fs from 'fs';
import { load } from 'js-yaml';
import * as path from 'path';
import { AppModule } from './app.module';
import { CorrelationIdInterceptor } from './common/interceptors';

async function bootstrap() {
  const certPath =
    process.env.HTTPS_CERT_PATH ||
    path.join(__dirname, '..', 'keys', 'engine-cert.pem');
  const keyPath =
    process.env.HTTPS_KEY_PATH ||
    path.join(__dirname, '..', 'keys', 'engine-key.pem');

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

  const port = process.env.PORT || 3002;
  await app.listen(port);

  logger.log(`Engine Service is running on: https://localhost:${port}/api`);
  logger.log(`Health check available at: https://localhost:${port}/health`);
  logger.log(
    `API Documentation (Swagger UI): https://localhost:${port}/api-docs`,
  );
}

function setupSwagger(app: INestApplication, logger: Logger): void {
  try {
    // Try to load openapi.yaml if it exists
    const openApiPath = path.resolve(__dirname, '../openapi.yaml');

    if (fs.existsSync(openApiPath)) {
      const file = fs.readFileSync(openApiPath, 'utf8');
      const swaggerDocument = load(file) as OpenAPIObject;

      SwaggerModule.setup('api-docs', app, swaggerDocument, {
        swaggerOptions: {
          persistAuthorization: true,
        },
      });

      logger.log('Swagger UI configured from openapi.yaml');
    } else {
      // Fallback: generate from decorators
      logger.warn('openapi.yaml not found, generating Swagger from decorators');

      const config = new DocumentBuilder()
        .setTitle('Game Engine Service')
        .setDescription('Match authority and rules enforcement')
        .setVersion('1.0')
        .addBearerAuth()
        .addTag('matches', 'Match lifecycle operations')
        .addTag('draft', 'Snake draft selection phase')
        .addTag('gameplay', 'Turn-based gameplay')
        .build();

      const document = SwaggerModule.createDocument(app, config);
      SwaggerModule.setup('api-docs', app, document, {
        swaggerOptions: {
          persistAuthorization: true,
        },
      });

      logger.log('Swagger UI configured from decorators');
    }
  } catch (error) {
    logger.error('Failed to setup Swagger', error);
  }
}

bootstrap();
