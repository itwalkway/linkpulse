export type SoftwareAppSchemaInput = {
  name: string;
  description: string;
  url: string;
  applicationCategory?: string;
  operatingSystem?: string;
  offers?: {
    price: string;
    priceCurrency: string;
  };
};

export interface SoftwareApplicationJsonLd {
  "@context": "https://schema.org";
  "@type": "SoftwareApplication" | "WebApplication";
  name: string;
  description: string;
  url: string;
  applicationCategory: string;
  operatingSystem: string;
  offers?: {
    "@type": "Offer";
    price: string;
    priceCurrency: string;
  };
}

export function buildApplicationJsonLd(
  type: "SoftwareApplication" | "WebApplication",
  input: SoftwareAppSchemaInput
): SoftwareApplicationJsonLd {
  const schema: SoftwareApplicationJsonLd = {
    "@context": "https://schema.org",
    "@type": type,
    name: input.name,
    description: input.description,
    url: input.url,
    applicationCategory: input.applicationCategory ?? "UtilitiesApplication",
    operatingSystem: input.operatingSystem ?? "Web",
  };

  if (input.offers) {
    schema.offers = {
      "@type": "Offer",
      price: input.offers.price,
      priceCurrency: input.offers.priceCurrency,
    };
  }

  return schema;
}
