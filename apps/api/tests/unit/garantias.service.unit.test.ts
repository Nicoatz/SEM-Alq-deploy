import { createHash } from 'crypto';
import type { AuthenticatedUser } from '../../src/gateway/middlewares/auth.middleware';
import type {
  ContratoBorradorResponse,
  CreateInmuebleCompletoDTO,
  CrearSolicitudRequest,
  InmuebleDTO,
  SolicitudResponse,
  TipoGarantiaItemDTO,
} from '../../src/dtos';
import type { IContratoRepository } from '../../src/repositories/contrato.repository';
import type { IInmuebleRepository } from '../../src/repositories/inmueble.repository';
import type { ISolicitudRepository } from '../../src/repositories/solicitud.repository';
import { lookupRepository } from '../../src/repositories/lookup.repository';
import { InmuebleService } from '../../src/services/inmueble.service';
import { SolicitudService } from '../../src/services/solicitud.service';
import { ContratoService } from '../../src/services/contrato.service';
import { validarContratoCompleto } from '../../src/services/contrato-envio.validacion';
import {
  MAX_GARANTIA_PDF_BYTES,
  validarArchivoGarantiaPdf,
  validarGarantiasPdfInput,
} from '../../src/services/garantia-pdf.validacion';

const locatarioUser: AuthenticatedUser = {
  id: 20,
  nombre: 'Lucía',
  apellido: 'Locataria',
  email: 'locataria@example.com',
  numero_documento: '32123456',
  telefono: '5493511234567',
  roles: ['locatario'],
  authUserId: 'auth-locatario-20',
};

const locadorUser: AuthenticatedUser = {
  id: 30,
  nombre: 'Carlos',
  apellido: 'Locador',
  email: 'locador@example.com',
  numero_documento: '28123456',
  telefono: '5493517654321',
  roles: ['locador', 'locatario'],
  authUserId: 'auth-locador-30',
};

const garantiaPropietaria: TipoGarantiaItemDTO = {
  id: 1,
  codigo: 'propietaria',
  nombre: 'Garantía propietaria',
};

const garantiaReciboSueldo: TipoGarantiaItemDTO = {
  id: 4,
  codigo: 'recibo_sueldo',
  nombre: 'Garante con recibo de sueldo',
};

const inmuebleBase: InmuebleDTO = {
  id: 10,
  id_locador: locadorUser.id,
  tipo: 1,
  descripcion: 'Departamento céntrico',
  provincia: 'Córdoba',
  ciudad: 'Córdoba',
  barrio: 'Centro',
  direccion: 'Av. Colón',
  numero: 500,
  piso: '2A',
  m2_totales: 60,
  m2_cubiertos: 55,
  ambientes: 2,
  dormitorios: 1,
  banos: 1,
  antiguedad: 5,
  precio_publicado: 350000,
  estado_alquiler: 'publicado',
  fecha_disponible: null,
  servicios: 1,
};

function payloadInmueble(
  overrides: Partial<CreateInmuebleCompletoDTO> = {}
): CreateInmuebleCompletoDTO {
  return {
    tipo: 1,
    descripcion: 'Departamento céntrico',
    provincia: 'Córdoba',
    ciudad: 'Córdoba',
    barrio: 'Centro',
    direccion: 'Av. Colón',
    numero: 500,
    piso: '2A',
    m2_totales: 60,
    m2_cubiertos: 55,
    ambientes: 2,
    dormitorios: 1,
    banos: 1,
    antiguedad: 5,
    precio_publicado: 350000,
    estado_alquiler: 'publicado',
    fecha_disponible: null,
    servicios: 1,
    tags: [1],
    garantias_exigidas: [1, 4],
    fotos: [
      { url: 'https://example.com/1.jpg', peso_kb: 100, formato: 'jpg', es_principal: true },
      { url: 'https://example.com/2.jpg', peso_kb: 100, formato: 'jpg', es_principal: false },
      { url: 'https://example.com/3.jpg', peso_kb: 100, formato: 'jpg', es_principal: false },
    ],
    condiciones_contrato: {
      monto_alquiler: 350000,
      expensas: 40000,
      indice_aumento: 1,
      frecuencia_ajuste: 'Semestral',
      duracion_meses: 24,
      deposito: 350000,
      interes_por_dia: null,
      dias_gracia: null,
      medios_pago: [1],
    },
    ...overrides,
  };
}

function payloadSolicitud(
  overrides: Partial<CrearSolicitudRequest> = {}
): CrearSolicitudRequest {
  return {
    id_inmueble: inmuebleBase.id,
    mensaje: 'Adjunto garantía propietaria y recibos.',
    telefono: '+5493511234567',
    email: 'locataria@example.com',
    ocupacion: 'relacion_dependencia',
    ingresos: 900000,
    convivientes: 1,
    mascotas: false,
    detalle_mascotas: null,
    garantias_pdf: [{ path: `${locatarioUser.authUserId}/garantia.pdf`, nombre: 'garantia.pdf' }],
    acepta_condiciones: true,
    ...overrides,
  };
}

function borradorContratoBase(
  overrides: Partial<ContratoBorradorResponse> = {}
): ContratoBorradorResponse {
  return {
    id: 50,
    codigo: null,
    estado: 'borrador',
    id_solicitud: 100,
    inmueble: {
      id: inmuebleBase.id,
      direccion: inmuebleBase.direccion,
      numero: inmuebleBase.numero,
      piso: inmuebleBase.piso ?? null,
      barrio: inmuebleBase.barrio,
      precio_publicado: inmuebleBase.precio_publicado,
    },
    locador: {
      id: locadorUser.id,
      nombre: locadorUser.nombre,
      apellido: locadorUser.apellido ?? '',
      numero_documento: locadorUser.numero_documento,
      email: locadorUser.email,
      telefono: locadorUser.telefono ?? null,
    },
    locatario: {
      id: locatarioUser.id,
      nombre: locatarioUser.nombre,
      apellido: locatarioUser.apellido ?? '',
      numero_documento: locatarioUser.numero_documento,
      email: locatarioUser.email,
      telefono: locatarioUser.telefono ?? null,
    },
    garantias_ofrecidas: [],
    garantias_exigidas: [garantiaPropietaria],
    garantias_pdf: [
      {
        id: 1,
        nombre: 'garantia.pdf',
        tamano_bytes: 128,
        subido_en: '2026-12-09T10:00:00.000Z',
        url: 'https://signed.example.test/garantia.pdf',
      },
    ],
    requiere_garantes: false,
    garantes: [],
    condiciones: {
      fecha_inicio_contrato: '2099-01-01',
      fecha_fin_contrato: '2100-12-31',
      duracion_meses: 24,
      monto_alquiler: 350000,
      deposito: 350000,
      dias_para_vencimiento: 10,
      indice_aumento: 1,
      frecuencia_ajuste: 'semestral',
      medios_pago: [1],
      dias_gracia: null,
      interes_por_dia: null,
    },
    pdf: {
      nombre: 'contrato.pdf',
      tamano_bytes: 2048,
      subido_en: '2026-12-09T10:00:00.000Z',
      url: 'https://signed.example.test/contrato.pdf',
    },
    ultimo_paso: 4,
    fecha_inicio_vencida: false,
    ...overrides,
  };
}

describe('Validación pura de garantías PDF', () => {
  it('acepta rutas propias y normaliza el nombre de archivo', () => {
    const resultado = validarGarantiasPdfInput(
      [{ path: 'auth-locatario-20/doc-1.pdf', nombre: 'C:\\fakepath\\Escritura.PDF' }],
      'auth-locatario-20'
    );

    expect(resultado).toEqual([
      { path: 'auth-locatario-20/doc-1.pdf', nombre: 'Escritura.PDF' },
    ]);
  });

  it('rechaza rutas de otro usuario, traversal, duplicados y no-PDF', () => {
    expect(() =>
      validarGarantiasPdfInput(
        [{ path: 'otro-usuario/doc.pdf', nombre: 'doc.pdf' }],
        'auth-locatario-20'
      )
    ).toThrow(/no corresponde al usuario autenticado/);

    expect(() =>
      validarGarantiasPdfInput(
        [{ path: 'auth-locatario-20/../otro.pdf', nombre: 'otro.pdf' }],
        'auth-locatario-20'
      )
    ).toThrow(/no corresponde al usuario autenticado/);

    expect(() =>
      validarGarantiasPdfInput(
        [
          { path: 'auth-locatario-20/a.pdf', nombre: 'a.pdf' },
          { path: 'auth-locatario-20/a.pdf', nombre: 'a.pdf' },
        ],
        'auth-locatario-20'
      )
    ).toThrow(/más de una vez/);

    expect(() => validarArchivoGarantiaPdf(Buffer.from('NO_ES_PDF'))).toThrow(/PDF válido/);
    expect(() => validarArchivoGarantiaPdf(Buffer.alloc(0))).toThrow(/vacío/);
    expect(() =>
      validarArchivoGarantiaPdf(Buffer.alloc(MAX_GARANTIA_PDF_BYTES + 1, 0x25))
    ).toThrow(/5 MB/);
  });
});

describe('InmuebleService - garantías exigidas en carga, edición y consulta', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('valida y persiste garantias_exigidas al crear y modificar una propiedad', async () => {
    jest.spyOn(lookupRepository, 'getTipoById').mockResolvedValue({ id: 1, descripcion: 'Departamento' });
    jest.spyOn(lookupRepository, 'getGarantiasByIds').mockResolvedValue([
      garantiaPropietaria,
      garantiaReciboSueldo,
    ]);

    const registrarPropiedadCompleta = jest.fn().mockResolvedValue(inmuebleBase);
    const actualizarPropiedadCompleta = jest.fn().mockResolvedValue(inmuebleBase);
    const findById = jest.fn().mockResolvedValue(inmuebleBase);

    const service = new InmuebleService(
      {
        registrarPropiedadCompleta,
        actualizarPropiedadCompleta,
        findById,
      } as unknown as IInmuebleRepository,
      {} as IContratoRepository
    );

    await service.registrarPropiedadCompleta(
      payloadInmueble({ garantias_exigidas: [1, 4, 1] }),
      locadorUser.id
    );

    expect(registrarPropiedadCompleta).toHaveBeenCalledWith(
      locadorUser.id,
      expect.objectContaining({ garantias_exigidas: [1, 4] })
    );

    await service.update(inmuebleBase.id, locadorUser.id, { garantias_exigidas: [1, 4] });
    expect(actualizarPropiedadCompleta).toHaveBeenCalledWith(
      inmuebleBase.id,
      locadorUser.id,
      expect.objectContaining({ garantias_exigidas: [1, 4] })
    );
  });

  it('rechaza garantías inexistentes o con formato inválido en alta y modificación', async () => {
    jest.spyOn(lookupRepository, 'getTipoById').mockResolvedValue({ id: 1, descripcion: 'Departamento' });
    jest.spyOn(lookupRepository, 'getGarantiasByIds').mockResolvedValue([garantiaPropietaria]);

    const service = new InmuebleService(
      {
        findById: jest.fn().mockResolvedValue(inmuebleBase),
        registrarPropiedadCompleta: jest.fn(),
        actualizarPropiedadCompleta: jest.fn(),
      } as unknown as IInmuebleRepository,
      {} as IContratoRepository
    );

    await expect(
      service.registrarPropiedadCompleta(payloadInmueble({ garantias_exigidas: [1, 999] }), locadorUser.id)
    ).rejects.toThrow(/Alguna garantía exigida no existe/);

    await expect(
      service.update(inmuebleBase.id, locadorUser.id, { garantias_exigidas: ['1'] as unknown as number[] })
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('SolicitudService - garantías con PDF y prohibición de checkboxes', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function crearSolicitudFixture(garantiasExigidas: TipoGarantiaItemDTO[]) {
    const pdfBuffer = Buffer.from('%PDF-1.4 contenido de prueba');
    const eliminarGarantiasPdf = jest.fn().mockResolvedValue(undefined);
    const create = jest.fn().mockResolvedValue({ success: true, statusCode: 201, id: 100 });
    const responseStub: SolicitudResponse = {
      id: 100,
      estado: 'pendiente',
      mensaje: 'Adjunto garantía',
      fecha_creacion: '2026-12-09T12:00:00.000Z',
      fecha_respuesta: null,
      inmueble: {
        id: inmuebleBase.id,
        direccion: inmuebleBase.direccion,
        numero: inmuebleBase.numero,
        piso: inmuebleBase.piso,
        barrio: inmuebleBase.barrio,
        foto_principal: null,
      },
      postulante: {
        id: locatarioUser.id,
        nombre: locatarioUser.nombre,
        apellido: locatarioUser.apellido,
        dni: locatarioUser.numero_documento,
        telefono: '5493511234567',
        email: locatarioUser.email,
      },
      legajo: {
        ocupacion: 'relacion_dependencia',
        ingresos: 900000,
        convivientes: 1,
        mascotas: false,
        detalle_mascotas: null,
        garantias: [],
      },
      garantias_pdf: [
        {
          id: 1,
          nombre: 'garantia.pdf',
          tamano_bytes: pdfBuffer.length,
          subido_en: '2026-12-09T12:00:00.000Z',
          url: 'https://signed.example.test/garantia.pdf',
        },
      ],
    };

    const solicitudRepo: Partial<ISolicitudRepository> = {
      findActiveByInmuebleAndLocatario: jest.fn().mockResolvedValue(null),
      getGarantiasExigidasByInmuebleId: jest.fn().mockResolvedValue(garantiasExigidas),
      descargarGarantiaPdf: jest.fn().mockResolvedValue({ estado: 'ok', archivo: pdfBuffer }),
      eliminarGarantiasPdf,
      getSituacionByNombre: jest.fn().mockResolvedValue({ id: 2, nombre: 'relación de dependencia' }),
      getEstadoById: jest.fn().mockResolvedValue({ id: 1, nombre: 'pendiente' }),
      getSituaciones: jest.fn().mockResolvedValue([{ id: 1, nombre: '-' }]),
      getGarantias: jest.fn().mockResolvedValue([garantiaPropietaria, garantiaReciboSueldo]),
      create,
      findByIdWithRelations: jest.fn().mockResolvedValue(responseStub),
    };

    const inmuebleRepo: Pick<IInmuebleRepository, 'findById'> = {
      findById: jest.fn().mockResolvedValue(inmuebleBase),
    };

    return {
      service: new SolicitudService(
        solicitudRepo as ISolicitudRepository,
        inmuebleRepo
      ),
      create,
      eliminarGarantiasPdf,
      solicitudRepo,
      pdfBuffer,
    };
  }

  it('prepare devuelve las garantías exigidas por la propiedad y requiere_garantia_pdf', async () => {
    jest.spyOn(lookupRepository, 'getUsuarioById').mockResolvedValue({
      id: locatarioUser.id,
      nombre: locatarioUser.nombre,
      apellido: locatarioUser.apellido,
      email: locatarioUser.email,
      numero_documento: locatarioUser.numero_documento,
      telefono: locatarioUser.telefono,
    });

    const { service } = crearSolicitudFixture([garantiaPropietaria, garantiaReciboSueldo]);
    const prep = await service.prepare(locatarioUser, inmuebleBase.id);

    expect(prep.garantias_exigidas).toEqual([1, 4]);
    expect(prep.garantias_exigidas_detalle).toEqual([garantiaPropietaria, garantiaReciboSueldo]);
    expect(prep.requiere_garantia_pdf).toBe(true);
  });

  it('rechaza si el locatario intenta marcar garantías ofrecidas', async () => {
    const { service, create } = crearSolicitudFixture([garantiaPropietaria]);

    await expect(
      service.create(locatarioUser, payloadSolicitud({ garantias: ['propietaria'] }))
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(create).not.toHaveBeenCalled();
  });

  it('exige al menos un PDF cuando el locador exige garantías', async () => {
    const { service, create } = crearSolicitudFixture([garantiaPropietaria]);

    await expect(
      service.create(locatarioUser, payloadSolicitud({ garantias_pdf: [] }))
    ).rejects.toMatchObject({ statusCode: 400, codigo: 'FALTA_GARANTIA_PDF' });

    expect(create).not.toHaveBeenCalled();
  });

  it('permite omitir PDF cuando el locador no exige garantías, y también permite adjuntar uno', async () => {
    const sinGarantias = crearSolicitudFixture([]);
    await sinGarantias.service.create(locatarioUser, payloadSolicitud({ garantias_pdf: [] }));
    expect(sinGarantias.create).toHaveBeenCalledWith(expect.any(Object), [], []);

    const conPdfOpcional = crearSolicitudFixture([]);
    await conPdfOpcional.service.create(locatarioUser, payloadSolicitud());
    const hashEsperado = createHash('sha256').update(conPdfOpcional.pdfBuffer).digest('hex');
    expect(conPdfOpcional.create).toHaveBeenCalledWith(
      expect.any(Object),
      [],
      [
        expect.objectContaining({
          storage_path: `${locatarioUser.authUserId}/garantia.pdf`,
          nombre_original: 'garantia.pdf',
          sha256: hashEsperado,
          formato: 'pdf',
        }),
      ]
    );
  });

  it('borra el PDF de Storage si el archivo subido no es un PDF válido', async () => {
    const fixture = crearSolicitudFixture([garantiaPropietaria]);
    (fixture.solicitudRepo.descargarGarantiaPdf as jest.Mock).mockResolvedValueOnce({
      estado: 'ok',
      archivo: Buffer.from('TEXTO_PLANO'),
    });

    await expect(
      fixture.service.create(locatarioUser, payloadSolicitud())
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(fixture.eliminarGarantiasPdf).toHaveBeenCalledWith([
      `${locatarioUser.authUserId}/garantia.pdf`,
    ]);
    expect(fixture.create).not.toHaveBeenCalled();
  });
});

describe('Contratos - garantes obligatorios solo con Garante con recibo de sueldo', () => {
  it('requiere días de gracia al enviar si el interés por mora es positivo', () => {
    const borrador = borradorContratoBase({
      condiciones: {
        ...borradorContratoBase().condiciones,
        interes_por_dia: 0.5,
        dias_gracia: null,
      },
    });

    expect(() => validarContratoCompleto(borrador, '2026-12-09')).toThrow(/días de gracia/);
  });

  it('exige índice y frecuencia al enviar aunque la oferta no tuviera ajuste', () => {
    const sinIndice = borradorContratoBase({
      condiciones: {
        ...borradorContratoBase().condiciones,
        indice_aumento: null,
        frecuencia_ajuste: null,
      },
    });
    expect(() => validarContratoCompleto(sinIndice, '2026-12-09')).toThrow(/índice de ajuste/);

    const sinFrecuencia = borradorContratoBase({
      condiciones: {
        ...borradorContratoBase().condiciones,
        frecuencia_ajuste: null,
      },
    });
    expect(() => validarContratoCompleto(sinFrecuencia, '2026-12-09')).toThrow(/periodicidad/);
  });

  it('exige garantes al enviar únicamente si requiere_garantes es true', () => {
    const sinRecibo = borradorContratoBase({ requiere_garantes: false, garantes: [] });
    expect(() => validarContratoCompleto(sinRecibo, '2026-12-09')).not.toThrow();

    const conReciboSinGarantes = borradorContratoBase({
      garantias_exigidas: [garantiaReciboSueldo],
      requiere_garantes: true,
      garantes: [],
    });
    expect(() => validarContratoCompleto(conReciboSinGarantes, '2026-12-09')).toThrow(
      /garante con recibo de sueldo/
    );

    const sinReciboConGarantes = borradorContratoBase({
      requiere_garantes: false,
      garantes: [
        { id: 1, nombre: 'Juan', apellido: 'Pérez', dni: '30111222', email: 'juan@example.com' },
      ],
    });
    expect(() => validarContratoCompleto(sinReciboConGarantes, '2026-12-09')).toThrow(
      /no exige garantes/
    );

    const conReciboYGarante = borradorContratoBase({
      garantias_exigidas: [garantiaReciboSueldo],
      requiere_garantes: true,
      garantes: [
        { id: 1, nombre: 'Juan', apellido: 'Pérez', dni: '30111222', email: 'juan@example.com' },
      ],
    });
    expect(() => validarContratoCompleto(conReciboYGarante, '2026-12-09')).not.toThrow();
  });

  it('ContratoService.obtenerDetalle incluye garantías exigidas, PDFs asociados y requiere_garantes', async () => {
    const findParaPdf = jest.fn().mockResolvedValue({
      estado: 4,
      pdf_storage_path: 'contrato-50/doc.pdf',
      envelope_id: null,
    });
    const findDetalle = jest.fn().mockResolvedValue({
      id: 50,
      codigo: 'CT-2026-0001',
      estado: 4,
      id_solicitud: 100,
      monto_alquiler: 350000,
      deposito: 350000,
      duracion_meses: 24,
      fecha_inicio_contrato: '2027-01-01',
      fecha_fin_contrato: '2028-12-31',
      dias_para_vencimiento: 10,
      frecuencia_ajuste: 'semestral',
      dias_gracia: null,
      interes_por_dia: null,
      indice: { id: 1, descripcion: 'ICL' },
      inmueble: {
        id: inmuebleBase.id,
        direccion: inmuebleBase.direccion,
        numero: inmuebleBase.numero,
        piso: inmuebleBase.piso ?? null,
        barrio: inmuebleBase.barrio,
        ciudad: inmuebleBase.ciudad,
      },
      partes: [],
      garantes: [],
      medios_pago: [{ id: 1, nombre: 'Transferencia' }],
      ajustes: [],
      pdf: null,
      garantias_exigidas: [garantiaPropietaria, garantiaReciboSueldo],
      garantias_pdf: [
        {
          id: 1,
          nombre: 'garantia.pdf',
          tamano_bytes: 512,
          subido_en: '2026-12-09T10:00:00.000Z',
          url: 'https://signed.example.test/garantia.pdf',
        },
      ],
      requiere_garantes: true,
    });

    const service = new ContratoService({
      findParaPdf,
      findDetalle,
    } as unknown as IContratoRepository);

    const detalle = await service.obtenerDetalle(locadorUser, 50);

    expect(detalle.garantias_exigidas).toEqual([garantiaPropietaria, garantiaReciboSueldo]);
    expect(detalle.garantias_pdf).toHaveLength(1);
    expect(detalle.requiere_garantes).toBe(true);
  });
});
