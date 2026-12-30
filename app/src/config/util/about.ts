// ZNotes n'a pas de service de compte en ligne : les liens de compte restent vides.
export const getCloudURL = (key: string) => {
    return key ? `/${key}` : "";
};
