import { NestFactory } from "@nestjs/core";
import { ValidationPipe, Logger } from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";
import { AppModule } from "./app.module";

async function bootstrap() {
	const logger = new Logger("Bootstrap");
	const port = process.env.PORT || 3003;

	const certPath =
		process.env.HTTPS_CERT_PATH ||
		path.join(__dirname, "..", "keys", "history-cert.pem");
	const keyPath =
		process.env.HTTPS_KEY_PATH ||
		path.join(__dirname, "..", "keys", "history-key.pem");

	let httpsOptions: { key: Buffer; cert: Buffer } | undefined;

	if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
		httpsOptions = {
			key: fs.readFileSync(keyPath),
			cert: fs.readFileSync(certPath),
		};
		logger.log("HTTPS enabled with self-signed certificates");
	} else {
		logger.warn(
			"HTTPS certificates not found, falling back to HTTP (development only)"
		);
	}

	const app = await NestFactory.create(AppModule, {
		httpsOptions,
	});

	app.useGlobalPipes(
		new ValidationPipe({
			whitelist: true,
			forbidNonWhitelisted: true,
			transform: true,
			transformOptions: {
				enableImplicitConversion: true,
			},
		})
	);

	app.enableCors({
		origin: process.env.CORS_ORIGIN || "*",
		credentials: true,
	});

	await app.listen(port, "0.0.0.0");

	const protocol = httpsOptions ? "https" : "http";
	logger.log(
		`History Service is running on: ${protocol}://localhost:${port}`
	);
	logger.log(
		`Health check available at: ${protocol}://localhost:${port}/health`
	);
}

bootstrap();
