export type M1MProvisioningDefinition = {
  code: "SAUDE";
  name: string;
  packageKey: string;
};

const SAUDE_PROVISIONING:
  M1MProvisioningDefinition = {
    code: "SAUDE",
    name: "M1M Saúde",
    packageKey: "m1m-saude",
  };

export const productProvisioningRouter = {
  resolve(
    productCode: string,
  ): M1MProvisioningDefinition {
    const normalized =
      productCode
        .trim()
        .toUpperCase();

    if (normalized !== "SAUDE") {
      throw new Error(
        "Produto contratado não suportado.",
      );
    }

    return SAUDE_PROVISIONING;
  },
};