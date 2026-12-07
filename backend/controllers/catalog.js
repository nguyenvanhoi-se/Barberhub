import { randomUUID } from 'node:crypto';
import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';
import { v2 as cloudinary } from 'cloudinary';
import { Appointment, Category, Hairstyle, Product, Promotion, Service, Settings, Supplier, User, settings } from '../models/index.js';
import { check, choice, cleanText, fold, id, ids, integer, isoDay, list, search, today } from '../utils/rules.js';

const resources = { categories: Category, services: Service, products: Product, suppliers: Supplier, promotions: Promotion, hairstyles: Hairstyle };
const optional = (body, key, max = 500) => cleanText(body[key] ?? '', max, false);
const base = body => ({ name: cleanText(body.name, 120), ...(typeof body.active === 'boolean' && { active: body.active }) });

async function serviceData(body, key) {
  const category = id(body.category);
  check(await Category.exists({ _id: category }), 'Không tìm thấy danh mục.');
  const components = body.components?.length ? ids(body.components) : [];
  if (components.length) {
    check(!components.includes(key), 'Combo không thể chứa chính nó.');
    check(await Service.countDocuments({ _id: { $in: components }, active: true, components: { $size: 0 } }) === components.length,
      'Combo chỉ gồm các dịch vụ đơn đang hoạt động.');
    if (key) check(!await Service.exists({ components: key }), 'Dịch vụ đang nằm trong một combo khác.');
  }
  const duration = integer(body.duration, 5, 480);
  check(duration % 5 === 0, 'Thời lượng phải chia hết cho 5 phút.');
  return { category, components, duration, price: integer(body.price), description: optional(body, 'description', 1500) };
}

const productData = body => ({
  sku: cleanText(body.sku, 40).toUpperCase(), kind: choice(body.kind, ['retail', 'supply']),
  unit: cleanText(body.unit, 40), price: integer(body.price ?? 0), lowStock: integer(body.lowStock ?? 0, 0, 1_000_000),
  ...(body.description !== undefined && { description: optional(body, 'description', 900) })
});

function promotionData(body) {
  const kind = choice(body.kind, ['percent', 'fixed']);
  const code = cleanText(body.code, 30).toUpperCase();
  check(/^[A-Z0-9_-]+$/.test(code), 'Mã chỉ gồm chữ cái, số, dấu gạch ngang hoặc gạch dưới.');
  const startDay = isoDay(body.startDay);
  const endDay = isoDay(body.endDay);
  check(endDay >= startDay, 'Ngày kết thúc phải sau ngày bắt đầu.');
  return {
    kind, code, startDay, endDay, amount: integer(body.amount, 1, kind === 'percent' ? 100 : 1_000_000_000),
    minimum: integer(body.minimum ?? 0), cap: integer(body.cap ?? 0), limit: integer(body.limit ?? 0, 0, 1_000_000)
  };
}

export async function catalogList(req, res) {
  const Model = Object.hasOwn(resources, req.params.resource) && resources[req.params.resource];
  check(Model, 'Không tìm thấy danh mục dữ liệu.', 404);
  const filter = search(req.query);
  if (req.query.active === 'true' || req.query.active === 'false') filter.active = req.query.active === 'true';
  if (Model === Product && req.query.kind) filter.kind = choice(req.query.kind, ['retail', 'supply']);
  if (Model === Product && req.query.low === 'true') filter.$expr = { $lte: ['$stock', '$lowStock'] };
  if (Model === Service && req.query.category) filter.category = id(req.query.category);
  res.json(await list(Model, filter, req.query));
}

export async function saveCatalog(req, res) {
  const Model = Object.hasOwn(resources, req.params.resource) && resources[req.params.resource];
  check(Model, 'Không tìm thấy danh mục dữ liệu.', 404);
  const key = req.params.id && id(req.params.id);
  const body = req.body;
  const extra = {
    Category: () => ({ description: optional(body, 'description') }),
    Service: () => serviceData(body, key),
    Product: () => productData(body),
    Supplier: () => Object.fromEntries(['phone', 'email', 'address', 'note'].map(field => [field, optional(body, field)])),
    Promotion: () => promotionData(body),
    Hairstyle: () => ({ description: optional(body, 'description'), featuredOrder: integer(body.featuredOrder ?? 0, 0, 1000) })
  };
  const data = { ...base(body), ...await extra[Model.modelName]() };
  data.search = fold([data.name, data.sku, data.code, data.phone].filter(Boolean).join(' '));
  const item = key
    ? await Model.findByIdAndUpdate(key, data, { new: true, runValidators: true })
    : await Model.create(data);
  check(item, 'Không tìm thấy bản ghi.', 404);
  res.status(key ? 200 : 201).json(item);
}

export async function publicCatalog(_req, res) {
  const day = today();
  const [shop, categories, allServices, barbers, promotions, hairstyles, products] = await Promise.all([
    settings(), Category.find({ active: true }).select('name description').sort({ createdAt: 1 }).lean(),
    Service.find({ active: true }).sort({ createdAt: 1 }).lean(),
    User.find({ role: 'barber', active: true }).select('name bio image skills').sort({ name: 1 }).lean(),
    Promotion.find({ active: true, startDay: { $lte: day }, endDay: { $gte: day },
      $or: [{ limit: 0 }, { $expr: { $gt: ['$limit', '$used'] } }] })
      .select('name code kind amount minimum cap startDay endDay').sort({ createdAt: -1 }).lean(),
    Hairstyle.find({ active: true }).select('name description image imagePreset').sort({ featuredOrder: 1, _id: 1 }).limit(12).lean(),
    Product.find({ active: true, kind: 'retail' }).select('name price unit description image stock').sort({ createdAt: -1 }).limit(12).lean()
  ]);
  const categoryIds = new Set(categories.map(item => String(item._id)));
  const valid = allServices.filter(item => categoryIds.has(String(item.category)));
  const simpleIds = new Set(valid.filter(item => !item.components.length).map(item => String(item._id)));
  const services = valid.filter(item => item.components.every(component => simpleIds.has(String(component))));
  const { name, logo, banner, description, address, phone, email, hours, holidays, tiers, facebook, instagram, tiktok } = shop;
  res.json({ shop: { name, logo, banner, description, address, phone, email, hours, holidays, tiers, facebook, instagram, tiktok },
    categories, services, barbers, promotions, hairstyles, products: products.map(({ stock, ...item }) => ({ ...item, available: stock > 0 })) });
}

export const upload = multer({
  storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 2 }
}).single('image');

const mediaFields = {
  services: [Service, 'image'], products: [Product, 'image'], employees: [User, 'image'],
  logo: [Settings, 'logo'], banner: [Settings, 'banner'], 'booking-qr': [Settings, 'bookingQr'], hairstyles: [Hairstyle, 'image']
};

async function destroyImage(publicId) {
  if (!publicId?.startsWith('barberhub/')) return;
  try {
    const sources = [...Object.values(mediaFields), [Appointment, 'payment.qr']];
    const references = await Promise.all(sources.map(([Model, field]) =>
      Model.exists({ [`${field}.publicId`]: publicId })));
    if (!references.some(Boolean)) await cloudinary.uploader.destroy(publicId, { invalidate: true, timeout: 5000 });
  } catch (error) {
    console.warn('Không thể dọn ảnh Cloudinary:', error.name);
  }
}

export function allowImage(req, _res, next) {
  const resource = Object.hasOwn(mediaFields, req.params.resource) && mediaFields[req.params.resource];
  check(resource, 'Loại ảnh không hợp lệ.', 404);
  const [Model] = resource;
  const own = req.params.id === 'me' && Model === User && req.user.role !== 'customer';
  check(req.user.role === 'admin' || own, 'Bạn không có quyền cập nhật ảnh này.', 403);
  next();
}

export async function saveImage(req, res) {
  const config = [process.env.CLOUDINARY_CLOUD_NAME, process.env.CLOUDINARY_API_KEY, process.env.CLOUDINARY_API_SECRET];
  const [Model, field] = mediaFields[req.params.resource];
  const own = req.params.id === 'me' && Model === User;
  const filter = Model === Settings ? { key: 'shop' } : { _id: own ? req.user._id : id(req.params.id) };
  if (Model === User) filter.role = { $ne: 'customer' };
  const item = await Model.findOne(filter);
  check(item, 'Không tìm thấy bản ghi.', 404);
  const type = req.file && await fileTypeFromBuffer(req.file.buffer).catch(() => null);
  check(type && ['image/jpeg', 'image/png', 'image/webp'].includes(type.mime), 'Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.', 415);
  check(config.every(Boolean), 'Dịch vụ lưu ảnh chưa được cấu hình.', 503);
  cloudinary.config({ cloud_name: config[0], api_key: config[1], api_secret: config[2], secure: true });
  const uploaded = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      public_id: `barberhub/${randomUUID()}`, resource_type: 'image', format: field === 'bookingQr' ? 'png' : 'webp', overwrite: false,
      transformation: field === 'bookingQr' ? [] : [{ width: 1800, height: 1300, crop: 'limit' }, { quality: 'auto:good' }], timeout: 12000
    }, (error, result) => error ? reject(error) : resolve(result));
    stream.on('error', reject);
    stream.end(req.file.buffer);
  }).catch(() => check(false, 'Tải ảnh lên Cloudinary thất bại. Vui lòng thử lại.', 502));
  const media = { url: uploaded.secure_url, publicId: uploaded.public_id };
  const old = item[field]?.publicId;
  try {
    const update = await Model.updateOne({
      ...filter, [`${field}.publicId`]: old ?? { $exists: false }
    }, { $set: { [field]: media } });
    check(update.modifiedCount, 'Ảnh vừa được cập nhật ở phiên khác. Vui lòng thử lại.', 409);
  } catch (error) {
    await destroyImage(media.publicId);
    throw error;
  }
  await destroyImage(old);
  res.json(media);
}
